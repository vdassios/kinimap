import { readFileSync, readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { Miniflare } from "miniflare";
import cloudflare from "../cloudflare.config";
import {
  API_VERSION,
  JSON_BODY_MAX_BYTES,
  NOTE_TEXT_MAX_LENGTH,
  PHOTOS_PER_MAP,
  type CreatedMap,
  type Note,
  type SyncResponse,
} from "../shared/protocol";
import type { Env } from "../worker/env";
import worker from "../worker/index";
import { DAILY_R2_WRITE_LIMIT, SITE_PHOTO_LIMIT } from "../worker/photos";

const { name, compatibilityDate, env: bindings } = cloudflare.worker;
const miniflare = new Miniflare({
  workers: [
    {
      config: {
        name,
        compatibilityDate,
        env: bindings,
        manifest: { mainModule: "index.js", modules: { "index.js": { type: "esm", contents: "export default {};" } } },
      },
    },
  ],
});
let env: Env;

beforeAll(async () => {
  env = await miniflare.getBindings<Env>();
  for (const file of readdirSync("migrations").sort()) {
    const statements = readFileSync(`migrations/${file}`, "utf8")
      .split(";")
      .map((statement) => statement.trim());
    await env.DB.batch(statements.filter(Boolean).map((statement) => env.DB.prepare(statement)));
  }
});

afterAll(() => miniflare.dispose());

const PIN = { lat: 37.97, lng: 23.72 };
const PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
const OTHER_PHOTO = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 2]);
const THUMB = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 3]);

type WorkerRequest = Parameters<typeof worker.fetch>[0];

const visitorHeaders = (visitor: string, key = Buffer.from(visitor).toString("hex").padEnd(64, "0")) => ({
  "X-Visitor-Id": visitor,
  "X-Visitor-Key": key,
});

const send = (mapId: string, path: string, init: RequestInit = {}, workerEnv = env) =>
  worker.fetch(
    new Request(`http://x/api/${path}`, {
      ...init,
      headers: {
        "X-Api-Version": String(API_VERSION),
        "X-Map-Id": mapId,
        ...visitorHeaders("v1"),
        ...(init.headers as Record<string, string>),
      },
    }) as WorkerRequest,
    workerEnv,
  );

const put = (mapId: string, path: string, body: unknown, headers = {}) =>
  send(mapId, path, { method: "PUT", body: JSON.stringify(body), headers });

function putPhotos(mapId: string, noteId: string, photos: Uint8Array[], thumbs = photos.map(() => THUMB)) {
  const form = new FormData();
  form.append("note", JSON.stringify({ ...PIN, text: "" }));
  for (const photo of photos) form.append("photo", new File([photo], "photo.jpg", { type: "image/jpeg" }));
  for (const thumb of thumbs) form.append("thumb", new File([thumb], "thumb.jpg", { type: "image/jpeg" }));
  return send(mapId, `notes/${noteId}`, { method: "PUT", body: form });
}

async function newMap(): Promise<CreatedMap> {
  return (await send("", "maps", { method: "POST" })).json();
}

async function newNote(mapId: string, id: string, text = id): Promise<Note> {
  const response = await put(mapId, `notes/${id}`, { ...PIN, text });
  expect(response.status).toBe(200);
  return response.json();
}

async function sync(mapId: string, since = 0): Promise<SyncResponse> {
  const response = await send(mapId, `sync?since=${since}`);
  expect(response.status).toBe(200);
  return response.json();
}

const getPhoto = (mapId: string, noteId: string, index: number, size = "") =>
  worker.fetch(new Request(`http://x/api/maps/${mapId}/notes/${noteId}/photos/${index}${size}`) as WorkerRequest, env);

async function photoBytes(mapId: string, noteId: string, index: number, size = "") {
  return new Uint8Array(await (await getPhoto(mapId, noteId, index, size)).arrayBuffer());
}

async function photoKeys(mapId: string, prefix = "") {
  return (await env.PHOTOS.list({ prefix: `${mapId}/${prefix}` })).objects.map((object) => object.key);
}

describe("versions and routing", () => {
  it("asks an outdated client to reload", async () => {
    const response = await send("", "maps", { method: "POST", headers: { "X-Api-Version": String(API_VERSION - 1) } });
    expect(response.status).toBe(426);
  });

  it("answers 410 for a map that does not exist", async () => {
    expect((await send("0".repeat(32), "sync")).status).toBe(410);
  });

  it("answers 405 with the allowed methods for a wrong method", async () => {
    const response = await send("", "maps");
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("POST");
  });

  it("answers 404 for an unknown path", async () => {
    expect((await send("", "nope")).status).toBe(404);
  });

  it("answers a plain 500 that does not leak the error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const brokenDb = {
      prepare() {
        throw new Error("D1 is down at /srv/secret.ts:12");
      },
    } as unknown as D1Database;
    const response = await send("0".repeat(32), "sync", {}, { ...env, DB: brokenDb });
    vi.restoreAllMocks();
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Internal Server Error");
  });
});

describe("maps", () => {
  it("creates a map with an id and a deletion token", async () => {
    const response = await send("", "maps", { method: "POST" });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ id: expect.stringMatching(/^[0-9a-f]{32}$/), token: expect.any(String) });
  });

  it("deletes a map with its notes, verdicts, visitors, and photos only for the right token", async () => {
    const map = await newMap();
    await newNote(map.id, "n1");
    expect((await putPhotos(map.id, "p1", [PHOTO])).status).toBe(200);
    await put(map.id, "verdicts/050097669011", { verdict: "yes" });
    await put(map.id, "visitor", { name: "Ann" });

    const wrong = await send(map.id, "map", { method: "DELETE", body: JSON.stringify({ token: "nope" }) });
    expect(wrong.status).toBe(403);
    expect((await sync(map.id)).notes).toHaveLength(2);

    const right = await send(map.id, "map", { method: "DELETE", body: JSON.stringify({ token: map.token }) });
    expect(right.status).toBe(200);
    expect((await send(map.id, "sync")).status).toBe(410);
    for (const table of ["notes", "verdicts", "visitors", "visitor_keys"]) {
      const rows = await env.DB.prepare(`SELECT count(*) AS n FROM ${table} WHERE map_id = ?`).bind(map.id).first("n");
      expect(rows, table).toBe(0);
    }
    expect(await photoKeys(map.id)).toEqual([]);
  });
});

describe("isolation between maps", () => {
  it("keeps notes, verdicts, and visitor names apart and never returns map_id", async () => {
    const [a, b] = await Promise.all([newMap(), newMap()]);
    await newNote(a.id, "n1", "on a");
    await newNote(b.id, "n1", "on b");
    await put(a.id, "verdicts/050097669011", { verdict: "yes" });
    await put(a.id, "visitor", { name: "Ann" });
    await put(b.id, "visitor", { name: "Bob" });

    const [syncA, syncB] = await Promise.all([sync(a.id), sync(b.id)]);
    expect(syncA.notes.map(({ id, text }) => ({ id, text }))).toEqual([{ id: "n1", text: "on a" }]);
    expect(syncB.notes.map(({ id, text }) => ({ id, text }))).toEqual([{ id: "n1", text: "on b" }]);
    expect(syncA.verdicts.map(({ kaek }) => kaek)).toEqual(["050097669011"]);
    expect(syncB.verdicts).toEqual([]);
    expect(syncA.visitors).toEqual([{ id: "v1", name: "Ann" }]);
    expect(syncB.visitors).toEqual([{ id: "v1", name: "Bob" }]);
    expect(syncA.notes[0]).not.toHaveProperty("map_id");
  });
});

describe("visitor names", () => {
  it("refuses a name another visitor on the map uses, ignoring case, but lets its owner save it again", async () => {
    const [a, b] = await Promise.all([newMap(), newMap()]);
    expect((await put(a.id, "visitor", { name: "Ann" })).status).toBe(200);

    const taken = await put(a.id, "visitor", { name: " ann " }, visitorHeaders("v2"));
    expect(taken.status).toBe(422);
    expect((await put(a.id, "visitor", { name: "ANN" })).status).toBe(200);
    expect((await put(b.id, "visitor", { name: "Ann" }, visitorHeaders("v2"))).status).toBe(200);
    expect((await sync(a.id)).visitors).toEqual([{ id: "v1", name: "ANN" }]);
  });
});

describe("note authors", () => {
  it("lets only a note's author edit or delete it, taking the author from the headers, not the body", async () => {
    const { id: mapId } = await newMap();
    const note: Note = await (await put(mapId, "notes/n1", { ...PIN, text: "mine", visitor: "v2" })).json();
    expect(note.visitor).toBe("v1");

    const asV2 = visitorHeaders("v2");
    expect((await put(mapId, "notes/n1", { ...PIN, text: "theirs", seq: note.seq }, asV2)).status).toBe(403);
    expect((await send(mapId, `notes/n1?seq=${note.seq}`, { method: "DELETE", headers: asV2 })).status).toBe(403);
    expect((await sync(mapId)).notes.map(({ text }) => text)).toEqual(["mine"]);

    const edited = await put(mapId, "notes/n1", { ...PIN, text: "still mine", seq: note.seq });
    expect(await edited.json()).toMatchObject({ text: "still mine", visitor: "v1" });
  });

  it("refuses changes under a visitor id from a key other than the one it first synced with", async () => {
    const { id: mapId } = await newMap();
    await sync(mapId);

    const impostor = visitorHeaders("v1", "f".repeat(64));
    expect((await put(mapId, "verdicts/050097669011", { verdict: "yes" }, impostor)).status).toBe(401);
    expect((await sync(mapId)).verdicts).toEqual([]);
    expect((await send(mapId, "sync", { headers: { "X-Visitor-Key": "short" } })).status).toBe(400);
  });
});

describe("concurrent writes", () => {
  it("gives every create and edit a unique seq within each map", async () => {
    const maps = await Promise.all([newMap(), newMap()]);
    const ids = Array.from({ length: 10 }, (_, index) => `n${index}`);
    const createResponses = await Promise.all(maps.flatMap((map) => ids.map((id) => put(map.id, `notes/${id}`, { ...PIN, text: id }))));
    expect(createResponses.map((response) => response.status)).toEqual(createResponses.map(() => 200));
    const created = await Promise.all(createResponses.map((response) => response.json<Note>()));

    const editResponses = await Promise.all(
      created.map((note, index) =>
        put(maps[Math.floor(index / ids.length)].id, `notes/${note.id}`, { ...PIN, text: "edited", seq: note.seq }),
      ),
    );
    expect(editResponses.map((response) => response.status)).toEqual(editResponses.map(() => 200));
    const edited = await Promise.all(editResponses.map((response) => response.json<Note>()));

    maps.forEach((map, mapIndex) => {
      const range = [mapIndex * ids.length, (mapIndex + 1) * ids.length];
      const seqs = [...created.slice(...range), ...edited.slice(...range)].map((note) => note.seq);
      expect(new Set(seqs).size, map.id).toBe(2 * ids.length);
    });
    for (const map of maps) expect((await sync(map.id)).notes.map((note) => note.text)).toEqual(ids.map(() => "edited"));
  });
});

describe("optimistic concurrency", () => {
  it("rejects an edit or delete based on an old seq with the current note", async () => {
    const { id: mapId } = await newMap();
    const original = await newNote(mapId, "n1");
    const edited: Note = await (await put(mapId, "notes/n1", { ...PIN, text: "new", seq: original.seq })).json();

    const staleEdit = await put(mapId, "notes/n1", { ...PIN, text: "stale", seq: original.seq });
    expect(staleEdit.status).toBe(409);
    expect(await staleEdit.json()).toEqual(edited);

    const staleDelete = await send(mapId, `notes/n1?seq=${original.seq}`, { method: "DELETE" });
    expect(staleDelete.status).toBe(409);
    expect(await staleDelete.json()).toEqual(edited);
  });

  it("refuses to empty a note without photos but lets a photo note lose its text", async () => {
    const { id: mapId } = await newMap();
    const textOnly = await newNote(mapId, "n1");
    expect((await put(mapId, "notes/n1", { ...PIN, text: " ", seq: textOnly.seq })).status).toBe(400);

    const photoNote: Note = await (await putPhotos(mapId, "p1", [PHOTO])).json();
    const withText: Note = await (await put(mapId, "notes/p1", { ...PIN, text: "caption", seq: photoNote.seq })).json();
    const emptied = await put(mapId, "notes/p1", { ...PIN, text: "", seq: withText.seq });
    expect(emptied.status).toBe(200);
    expect(await emptied.json()).toMatchObject({ text: "", photos: 1 });
  });
});

describe("photos", () => {
  it("stores uploads and their previews", async () => {
    const { id: mapId } = await newMap();
    expect((await putPhotos(mapId, "p1", [PHOTO, OTHER_PHOTO], [THUMB, OTHER_PHOTO])).status).toBe(200);
    expect(await photoBytes(mapId, "p1", 0)).toEqual(PHOTO);
    expect(await photoBytes(mapId, "p1", 1)).toEqual(OTHER_PHOTO);
    expect(await photoBytes(mapId, "p1", 0, "/thumb")).toEqual(THUMB);
    expect(await photoBytes(mapId, "p1", 1, "/thumb")).toEqual(OTHER_PHOTO);
  });

  it("rejects a form with fewer previews than photos", async () => {
    const { id: mapId } = await newMap();
    expect((await putPhotos(mapId, "p1", [PHOTO, PHOTO], [THUMB])).status).toBe(400);
    expect(await photoKeys(mapId)).toEqual([]);
  });

  it("serves a photo saved without a preview as its own preview", async () => {
    const { id: mapId } = await newMap();
    await env.PHOTOS.put(`${mapId}/old/0`, PHOTO);
    expect(await photoBytes(mapId, "old", 0, "/thumb")).toEqual(PHOTO);
  });

  it("deletes a note's photos and previews with the note", async () => {
    const { id: mapId } = await newMap();
    const note: Note = await (await putPhotos(mapId, "p1", [PHOTO, PHOTO])).json();
    expect((await send(mapId, `notes/p1?seq=${note.seq}`, { method: "DELETE" })).status).toBe(200);
    expect(await photoKeys(mapId)).toEqual([]);
  });

  it("rejects a file that is not a JPEG", async () => {
    const { id: mapId } = await newMap();
    const response = await putPhotos(mapId, "p1", [new TextEncoder().encode("<svg onload=alert(1)>")]);
    expect(response.status).toBe(400);
    expect(await photoKeys(mapId)).toEqual([]);
  });

  it("rejects a photo index past the per-note limit", async () => {
    const { id: mapId } = await newMap();
    expect((await getPhoto(mapId, "p1", 6)).status).toBe(400);
  });

  it("refuses photos past the map's quota and removes them from storage", async () => {
    const { id: mapId } = await newMap();
    await newNote(mapId, "filler");
    await env.DB.prepare("UPDATE notes SET photos = ? WHERE map_id = ? AND id = ?")
      .bind(PHOTOS_PER_MAP - 1, mapId, "filler")
      .run();

    const overQuota = await putPhotos(mapId, "q1", [PHOTO, PHOTO]);
    expect(overQuota.status).toBe(507);
    expect(await photoKeys(mapId, "q1/")).toEqual([]);
    expect((await sync(mapId)).notes.map((note) => note.id)).toEqual(["filler"]);

    expect((await putPhotos(mapId, "q1", [PHOTO])).status).toBe(200);
  });

  it("refuses photos past the site's quota with 503 and removes them from storage", async () => {
    const { id: fillerMap } = await newMap();
    await newNote(fillerMap, "filler");
    const live = await env.DB.prepare("SELECT COALESCE(SUM(photos), 0) AS n FROM notes WHERE deleted_at IS NULL").first<number>("n");
    await env.DB.prepare("UPDATE notes SET photos = ? WHERE map_id = ? AND id = 'filler'")
      .bind(SITE_PHOTO_LIMIT - (live ?? 0) - 1, fillerMap)
      .run();
    onTestFinished(async () => {
      await env.DB.prepare("DELETE FROM notes WHERE map_id = ?").bind(fillerMap).run();
    });

    const { id: mapId } = await newMap();
    const overQuota = await putPhotos(mapId, "q1", [PHOTO, PHOTO]);
    expect(overQuota.status).toBe(503);
    expect(await photoKeys(mapId)).toEqual([]);

    expect((await putPhotos(mapId, "q1", [PHOTO])).status).toBe(200);
  });

  it("refuses uploads and map deletion once today's R2 write budget is spent, but still saves text notes", async () => {
    const map = await newMap();
    await env.DB.prepare("INSERT INTO r2_writes (day, count) VALUES (date('now'), ?1) ON CONFLICT (day) DO UPDATE SET count = ?1")
      .bind(DAILY_R2_WRITE_LIMIT)
      .run();
    onTestFinished(async () => {
      await env.DB.prepare("DELETE FROM r2_writes").run();
    });

    expect((await putPhotos(map.id, "p1", [PHOTO])).status).toBe(503);
    expect(await photoKeys(map.id)).toEqual([]);
    const deletion = await send(map.id, "map", { method: "DELETE", body: JSON.stringify({ token: map.token }) });
    expect(deletion.status).toBe(503);
    await newNote(map.id, "n1");
    expect((await sync(map.id)).notes.map((note) => note.id)).toEqual(["n1"]);
  });

  it("keeps the original photos when a note is created twice", async () => {
    const { id: mapId } = await newMap();
    const original: Note = await (await putPhotos(mapId, "p1", [PHOTO])).json();
    const duplicate = await putPhotos(mapId, "p1", [OTHER_PHOTO, OTHER_PHOTO]);
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toEqual(original);
    expect(await photoBytes(mapId, "p1", 0)).toEqual(PHOTO);
    expect(await photoKeys(mapId)).toEqual([`${mapId}/p1/0`, `${mapId}/p1/0/thumb`]);
  });
});

describe("request bounds", () => {
  const oversized = JSON.stringify({ name: "a".repeat(JSON_BODY_MAX_BYTES) });

  it("answers 413 for an oversized JSON body", async () => {
    const { id: mapId } = await newMap();
    expect((await send(mapId, "visitor", { method: "PUT", body: oversized })).status).toBe(413);
  });

  it("answers 413 for an oversized body streamed without a Content-Length", async () => {
    const { id: mapId } = await newMap();
    const bytes = new TextEncoder().encode(oversized);
    const body = new ReadableStream({
      start(controller) {
        for (let offset = 0; offset < bytes.length; offset += 1024) controller.enqueue(bytes.slice(offset, offset + 1024));
        controller.close();
      },
    });
    const response = await send(mapId, "visitor", { method: "PUT", body, duplex: "half" } as RequestInit);
    expect(response.status).toBe(413);
  });

  it.each([
    ["text that is too long", { ...PIN, text: "a".repeat(NOTE_TEXT_MAX_LENGTH + 1) }],
    ["a kaek that is not 12 digits", { kaek: "12345", text: "x" }],
    ["a latitude out of range", { ...PIN, lat: 90.1, text: "x" }],
    ["a longitude out of range", { ...PIN, lng: -180.1, text: "x" }],
  ])("rejects a note with %s", async (_, note) => {
    const { id: mapId } = await newMap();
    expect((await put(mapId, "notes/n1", note)).status).toBe(400);
  });
});

describe("sync", () => {
  it("skips deleted notes on a first load and returns later edits and deletions after a seq", async () => {
    const { id: mapId } = await newMap();
    const a = await newNote(mapId, "a");
    const b = await newNote(mapId, "b");
    const c = await newNote(mapId, "c");
    const deletedC: Note = await (await send(mapId, `notes/c?seq=${c.seq}`, { method: "DELETE" })).json();
    expect((await sync(mapId)).notes.map((note) => note.id)).toEqual(["a", "b"]);

    await put(mapId, "notes/a", { ...PIN, text: "edited", seq: a.seq });
    await send(mapId, `notes/b?seq=${b.seq}`, { method: "DELETE" });
    const changes = (await sync(mapId, deletedC.seq)).notes;
    expect(changes.map(({ id, text, deleted_at }) => ({ id, text, deleted: deleted_at !== null }))).toEqual([
      { id: "a", text: "edited", deleted: false },
      { id: "b", text: "b", deleted: true },
    ]);
  });

  it("returns only the verdicts set or cleared after a seq, in the same order as notes", async () => {
    const { id: mapId } = await newMap();
    await put(mapId, "verdicts/050097669011", { verdict: "yes" });
    const note = await newNote(mapId, "a");
    await put(mapId, "verdicts/050097669012", { verdict: "no" });
    await put(mapId, "verdicts/050097669011", { verdict: null }, visitorHeaders("v2"));

    const changes = await sync(mapId, note.seq);
    expect(changes.notes).toEqual([]);
    expect(changes.verdicts.map(({ kaek, verdict, seq }) => ({ kaek, verdict, after: seq > note.seq }))).toEqual([
      { kaek: "050097669012", verdict: "no", after: true },
      { kaek: "050097669011", verdict: null, after: true },
    ]);
    expect((await sync(mapId, changes.verdicts.at(-1)!.seq)).verdicts).toEqual([]);
  });
});

describe("security headers", () => {
  it("sends them on JSON and photo responses, with a photo's own cache policy and sandbox", async () => {
    const { id: mapId } = await newMap();
    await putPhotos(mapId, "p1", [PHOTO]);
    const [jsonResponse, photoResponse] = await Promise.all([send(mapId, "sync"), getPhoto(mapId, "p1", 0)]);
    for (const response of [jsonResponse, photoResponse]) {
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("X-Frame-Options")).toBe("DENY");
      expect(response.headers.get("Referrer-Policy")).toBe("strict-origin");
    }
    expect(jsonResponse.headers.get("Cache-Control")).toBe("no-store");
    expect(jsonResponse.headers.get("Content-Security-Policy")).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(photoResponse.headers.get("Content-Type")).toBe("image/jpeg");
    expect(photoResponse.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    expect(photoResponse.headers.get("Content-Security-Policy")).toBe("default-src 'none'; sandbox");
  });
});
