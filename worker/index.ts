import {
  API_VERSION,
  ENTITY_ID_RE,
  FORM_OVERHEAD_BYTES,
  MAP_ID_RE,
  NAME_MAX_LENGTH,
  PHOTO_MAX_BYTES,
  PHOTOS_PER_MAP,
  PHOTOS_PER_NOTE,
  VERDICTS,
  type CreatedMap,
  type Note,
  type NoteInput,
  type ParcelVerdict,
  type Visitor,
} from "../shared/protocol";
import { stripJpegMetadata } from "./jpeg";

export interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
}

type Place = Pick<Note, "kaek" | "lat" | "lng">;

const ENTITY_ID = ENTITY_ID_RE.source.slice(1, -1);
const NOTE_PATH = new RegExp(`^/api/notes/(${ENTITY_ID})$`);
const PHOTO_PATH = new RegExp(`^/api/notes/(${ENTITY_ID})/photos/(\\d)$`);
const VERDICT_PATH = new RegExp(`^/api/verdicts/(${ENTITY_ID})$`);
const VISITOR_PATH = new RegExp(`^/api/visitors/(${ENTITY_ID})$`);

const nextSeq = (mapParam: string) => `(SELECT COALESCE(MAX(seq), 0) + 1 FROM notes WHERE map_id = ${mapParam})`;

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(text: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/** Creates an empty map; its deletion token is returned once and stored only as a hash. */
async function createMap(db: D1Database): Promise<Response> {
  const id = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  await db
    .prepare("INSERT INTO maps (id, token_hash, created_at) VALUES (?, ?, ?)")
    .bind(id, await sha256(token), Date.now())
    .run();
  return Response.json({ id, token } satisfies CreatedMap, { status: 201 });
}

const photoKey = (mapId: string, noteId: string, index: number) => `${mapId}/${noteId}/${index}`;

async function deleteMapPhotos(photos: R2Bucket, mapId: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const listed = await photos.list({ prefix: `${mapId}/`, cursor });
    if (listed.objects.length) await photos.delete(listed.objects.map((object) => object.key));
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
}

/** Deletes a map, and through foreign keys its notes, verdicts, and visitors, when the token matches. */
async function deleteMap({ DB: db, PHOTOS: photos }: Env, mapId: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const token = (body as { token?: unknown } | null)?.token;
  if (typeof token !== "string") return new Response("Bad token", { status: 400 });
  const deleted = await db
    .prepare("DELETE FROM maps WHERE id = ? AND token_hash = ? RETURNING id")
    .bind(mapId, await sha256(token.trim()))
    .first<{ id: string }>();
  if (!deleted) return new Response("Wrong token", { status: 403 });
  await deleteMapPhotos(photos, mapId);
  return Response.json(deleted);
}

/** Returns where a note sits: on a parcel (kaek only) or on the map (lat and lng only). */
function toPlace({ kaek = null, lat = null, lng = null }: Record<string, unknown>): Place | null {
  if (typeof kaek === "string" && lat === null && lng === null) return { kaek, lat, lng };
  if (kaek === null && typeof lat === "number" && typeof lng === "number") return { kaek, lat, lng };
  return null;
}

/** Reads a note; a new one needs text or photos, and an edit leaves the photos alone. */
function toNote(id: string, body: unknown, hasPhoto: boolean): NoteInput | null {
  if (typeof body !== "object" || body === null) return null;
  const fields = body as Record<string, unknown>;
  const { text, visitor, seq } = fields;
  if (typeof text !== "string" || typeof visitor !== "string") return null;
  const isEdit = typeof seq === "number";
  if (isEdit && hasPhoto) return null;
  if (!isEdit && !text.trim() && !hasPhoto) return null;
  const place = toPlace(fields);
  return place && { id, ...place, text, visitor, seq: isEdit ? seq : undefined };
}

interface NoteBody {
  fields: unknown;
  photos: Uint8Array[];
}

/** Returns the uploaded JPEGs stripped of metadata, or null when one is too large or not a JPEG. */
async function readPhotos(files: (File | string)[]): Promise<Uint8Array[] | null> {
  const photos: Uint8Array[] = [];
  for (const file of files) {
    if (!(file instanceof File) || file.size > PHOTO_MAX_BYTES) return null;
    const photo = stripJpegMetadata(new Uint8Array(await file.arrayBuffer()));
    if (!photo) return null;
    photos.push(photo);
  }
  return photos;
}

/** Reads a JSON note, or a form with the note's JSON in `note` and up to six JPEGs in `photo`. */
async function readNoteBody(request: Request): Promise<NoteBody | null> {
  if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data")) {
    return { fields: await request.json().catch(() => null), photos: [] };
  }
  const maxBytes = PHOTOS_PER_NOTE * PHOTO_MAX_BYTES + FORM_OVERHEAD_BYTES;
  if (Number(request.headers.get("Content-Length")) > maxBytes) return null;
  const form = await request.formData().catch(() => null);
  const note = form?.get("note");
  const files = form?.getAll("photo") ?? [];
  if (typeof note !== "string" || files.length < 1 || files.length > PHOTOS_PER_NOTE) return null;
  const photos = await readPhotos(files);
  if (!photos) return null;
  try {
    return { fields: JSON.parse(note), photos };
  } catch {
    return null;
  }
}

async function photosOnMap(db: D1Database, mapId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COALESCE(SUM(photos), 0) AS count FROM notes WHERE map_id = ? AND deleted_at IS NULL")
    .bind(mapId)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

/** Returns notes changed after the `since` sequence number, oldest first; a first load skips deleted notes. */
async function listChanges(db: D1Database, mapId: string, since: number): Promise<Response> {
  const { results } = await db
    .prepare("SELECT * FROM notes WHERE map_id = ?2 AND seq > ?1 AND (?1 > 0 OR deleted_at IS NULL) ORDER BY seq")
    .bind(since, mapId)
    .all<Note>();
  return Response.json(results);
}

function insertNote(db: D1Database, mapId: string, note: NoteInput, photos: number, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO notes (id, map_id, kaek, lat, lng, text, visitor, updated_at, photos, seq)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ${nextSeq("?2")}) ON CONFLICT DO NOTHING RETURNING *`,
    )
    .bind(note.id, mapId, note.kaek, note.lat, note.lng, note.text, note.visitor, now, photos);
}

function editNote(db: D1Database, mapId: string, note: NoteInput, now: number): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE notes SET text = ?1, visitor = ?2, updated_at = ?3, seq = ${nextSeq("?5")}
       WHERE id = ?4 AND map_id = ?5 AND seq = ?6 AND deleted_at IS NULL AND (photos > 0 OR ?7 <> '') RETURNING *`,
    )
    .bind(note.text, note.visitor, now, note.id, mapId, note.seq, note.text.trim());
}

/** Answers with the changed row; if nothing changed, with 409 and the current row, or 404 when there is none. */
async function answer(db: D1Database, mapId: string, id: string, changed: Note | null): Promise<Response> {
  if (changed) return Response.json(changed);
  const current = await db.prepare("SELECT * FROM notes WHERE id = ? AND map_id = ?").bind(id, mapId).first<Note>();
  return current ? Response.json(current, { status: 409 }) : new Response("Not found", { status: 404 });
}

/** Adds a note with optional photos while the map has room for them, or edits its text only if it still has the edit's base `seq`. */
async function saveNote({ DB: db, PHOTOS: photos }: Env, mapId: string, id: string, request: Request): Promise<Response> {
  const body = await readNoteBody(request);
  const count = body?.photos.length ?? 0;
  const note = body && toNote(id, body.fields, count > 0);
  if (!note) return new Response("Bad note", { status: 400 });
  if (count && (await photosOnMap(db, mapId)) + count > PHOTOS_PER_MAP) {
    return new Response("Photo limit reached", { status: 507 });
  }
  const now = Date.now();
  const save = note.seq === undefined ? insertNote(db, mapId, note, count, now) : editNote(db, mapId, note, now);
  const saved = await save.first<Note>();
  if (saved && count) {
    await Promise.all(
      body.photos.map((photo, index) => photos.put(photoKey(mapId, id, index), photo, { httpMetadata: { contentType: "image/jpeg" } })),
    );
  }
  return answer(db, mapId, id, saved);
}

/** Serves a note's photo so the browser shows it only as an image and keeps it, since it never changes. */
async function getPhoto(photos: R2Bucket, mapId: string, id: string, index: number): Promise<Response> {
  const photo = await photos.get(photoKey(mapId, id, index));
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(photo.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}

/** Deletes a note, and its photos, only if it still has the `seq` the deleting visitor saw. */
async function deleteNote({ DB: db, PHOTOS: photos }: Env, mapId: string, id: string, seq: number): Promise<Response> {
  if (!Number.isInteger(seq) || seq < 1) return new Response("Bad version", { status: 400 });
  const now = Date.now();
  const deleted = await db
    .prepare(
      `UPDATE notes SET deleted_at = ?1, updated_at = ?1, seq = ${nextSeq("?3")}
       WHERE id = ?2 AND map_id = ?3 AND seq = ?4 AND deleted_at IS NULL RETURNING *`,
    )
    .bind(now, id, mapId, seq)
    .first<Note>();
  if (deleted?.photos) {
    await photos.delete(Array.from({ length: deleted.photos }, (_, index) => photoKey(mapId, id, index)));
  }
  return answer(db, mapId, id, deleted);
}

async function listVerdicts(db: D1Database, mapId: string): Promise<Response> {
  const { results } = await db
    .prepare("SELECT kaek, verdict, updated_at, visitor FROM verdicts WHERE map_id = ?")
    .bind(mapId)
    .all<ParcelVerdict>();
  return Response.json(results);
}

/** Sets a parcel's verdict, or clears it with `null`, and records who changed it when; the last save wins. */
async function saveVerdict(db: D1Database, mapId: string, kaek: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const { verdict, visitor } = (body as Partial<ParcelVerdict> | null) ?? {};
  if (verdict !== null && !VERDICTS.includes(verdict as never)) return new Response("Bad verdict", { status: 400 });
  if (typeof visitor !== "string") return new Response("Bad visitor", { status: 400 });
  const saved = await db
    .prepare(
      `INSERT INTO verdicts (map_id, kaek, verdict, updated_at, visitor) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (map_id, kaek) DO UPDATE SET
         verdict = excluded.verdict, updated_at = excluded.updated_at, visitor = excluded.visitor
       RETURNING kaek, verdict, updated_at, visitor`,
    )
    .bind(mapId, kaek, verdict, Date.now(), visitor)
    .first<ParcelVerdict>();
  return Response.json(saved);
}

/** Lists the names visitors gave themselves on the map. */
async function listVisitors(db: D1Database, mapId: string): Promise<Response> {
  const { results } = await db.prepare("SELECT id, name FROM visitors WHERE map_id = ?").bind(mapId).all<Visitor>();
  return Response.json(results);
}

/** Sets the name a visitor's notes are shown with on the map; the last save wins. */
async function saveVisitor(db: D1Database, mapId: string, id: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const name = (body as Partial<Visitor> | null)?.name;
  if (typeof name !== "string" || !name.trim() || name.trim().length > NAME_MAX_LENGTH) {
    return new Response("Bad name", { status: 400 });
  }
  const saved = await db
    .prepare(
      `INSERT INTO visitors (map_id, id, name) VALUES (?, ?, ?)
       ON CONFLICT (map_id, id) DO UPDATE SET name = excluded.name RETURNING id, name`,
    )
    .bind(mapId, id, name.trim())
    .first<Visitor>();
  return Response.json(saved);
}

function route(request: Request, env: Env, mapId: string): Promise<Response> | Response {
  const db = env.DB;
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/map" && request.method === "DELETE") return deleteMap(env, mapId, request);
  if (pathname === "/api/notes" && request.method === "GET") {
    return listChanges(db, mapId, Number(searchParams.get("since")) || 0);
  }
  const id = NOTE_PATH.exec(pathname)?.[1];
  if (id && request.method === "PUT") return saveNote(env, mapId, id, request);
  if (id && request.method === "DELETE") return deleteNote(env, mapId, id, Number(searchParams.get("seq")));
  const [, photoNoteId, photoIndex] = PHOTO_PATH.exec(pathname) ?? [];
  if (photoNoteId && request.method === "GET") return getPhoto(env.PHOTOS, mapId, photoNoteId, Number(photoIndex));
  if (pathname === "/api/verdicts" && request.method === "GET") return listVerdicts(db, mapId);
  const kaek = VERDICT_PATH.exec(pathname)?.[1];
  if (kaek && request.method === "PUT") return saveVerdict(db, mapId, kaek, request);
  if (pathname === "/api/visitors" && request.method === "GET") return listVisitors(db, mapId);
  const visitor = VISITOR_PATH.exec(pathname)?.[1];
  if (visitor && request.method === "PUT") return saveVisitor(db, mapId, visitor, request);
  return new Response("Not found", { status: 404 });
}

async function handle(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith("/api/")) return new Response("Not found", { status: 404 });
  if (request.headers.get("X-Api-Version") !== String(API_VERSION)) {
    return new Response("Reload the page", { status: 426 });
  }
  if (pathname === "/api/maps" && request.method === "POST") return createMap(env.DB);
  const mapId = request.headers.get("X-Map-Id") ?? "";
  const map = MAP_ID_RE.test(mapId) && (await env.DB.prepare("SELECT id FROM maps WHERE id = ?").bind(mapId).first());
  if (!map) return new Response("No such map", { status: 410 });
  return route(request, env, mapId);
}

export default {
  async fetch(request, env) {
    const response = await handle(request, env);
    if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "no-store");
    return response;
  },
} satisfies ExportedHandler<Env>;
