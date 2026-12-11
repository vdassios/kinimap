import { API_VERSION, NAME_MAX_LENGTH, VERDICTS, type CreatedMap, type Note, type NoteInput, type ParcelVerdict, type Visitor } from "../src/note";

export interface Env {
  DB: D1Database;
}

type Place = Pick<Note, "kaek" | "lat" | "lng">;

const MAP_ID = /^[0-9a-f]{32}$/;
const NOTE_PATH = /^\/api\/notes\/([\w-]{1,64})$/;
const VERDICT_PATH = /^\/api\/verdicts\/([\w-]{1,64})$/;
const VISITOR_PATH = /^\/api\/visitors\/([\w-]{1,64})$/;

const NEXT_SEQ = "(SELECT COALESCE(MAX(seq), 0) + 1 FROM notes)";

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

/** Deletes a map, and through foreign keys its notes and verdicts, when the token matches. */
async function deleteMap(db: D1Database, mapId: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const token = (body as { token?: unknown } | null)?.token;
  if (typeof token !== "string") return new Response("Bad token", { status: 400 });
  const deleted = await db
    .prepare("DELETE FROM maps WHERE id = ? AND token_hash = ? RETURNING id")
    .bind(mapId, await sha256(token.trim()))
    .first<{ id: string }>();
  return deleted ? Response.json(deleted) : new Response("Wrong token", { status: 403 });
}

/** Returns where a note sits: on a parcel (kaek only) or on the map (lat and lng only). */
function toPlace({ kaek = null, lat = null, lng = null }: Record<string, unknown>): Place | null {
  if (typeof kaek === "string" && lat === null && lng === null) return { kaek, lat, lng };
  if (kaek === null && typeof lat === "number" && typeof lng === "number") return { kaek, lat, lng };
  return null;
}

function toNote(id: string, body: unknown): NoteInput | null {
  if (typeof body !== "object" || body === null) return null;
  const fields = body as Record<string, unknown>;
  const { text, visitor, seq } = fields;
  if (typeof text !== "string" || !text.trim() || typeof visitor !== "string") return null;
  const place = toPlace(fields);
  return place && { id, ...place, text, visitor, seq: typeof seq === "number" ? seq : undefined };
}

/** Returns notes changed after the `since` sequence number, oldest first; a first load skips deleted notes. */
async function listChanges(db: D1Database, mapId: string, since: number): Promise<Response> {
  const { results } = await db
    .prepare("SELECT * FROM notes WHERE map_id = ?2 AND seq > ?1 AND (?1 > 0 OR deleted_at IS NULL) ORDER BY seq")
    .bind(since, mapId)
    .all<Note>();
  return Response.json(results);
}

function insertNote(db: D1Database, mapId: string, note: NoteInput, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO notes (id, map_id, kaek, lat, lng, text, visitor, updated_at, seq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${NEXT_SEQ}) ON CONFLICT DO NOTHING RETURNING *`,
    )
    .bind(note.id, mapId, note.kaek, note.lat, note.lng, note.text, note.visitor, now);
}

function editNote(db: D1Database, mapId: string, note: NoteInput, now: number): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE notes SET text = ?, visitor = ?, updated_at = ?, seq = ${NEXT_SEQ}
       WHERE id = ? AND map_id = ? AND seq = ? AND deleted_at IS NULL RETURNING *`,
    )
    .bind(note.text, note.visitor, now, note.id, mapId, note.seq);
}

/** Answers with the changed row; if nothing changed, with 409 and the current row, or 404 when there is none. */
async function answer(db: D1Database, mapId: string, id: string, changed: Note | null): Promise<Response> {
  if (changed) return Response.json(changed);
  const current = await db.prepare("SELECT * FROM notes WHERE id = ? AND map_id = ?").bind(id, mapId).first<Note>();
  return current ? Response.json(current, { status: 409 }) : new Response("Not found", { status: 404 });
}

/** Adds a note, or edits it only if it still has the edit's base `seq`. */
async function saveNote(db: D1Database, mapId: string, id: string, request: Request): Promise<Response> {
  const note = toNote(id, await request.json().catch(() => null));
  if (!note) return new Response("Bad note", { status: 400 });
  const save = note.seq === undefined ? insertNote : editNote;
  return answer(db, mapId, id, await save(db, mapId, note, Date.now()).first<Note>());
}

/** Deletes a note only if it still has the `seq` the deleting visitor saw. */
async function deleteNote(db: D1Database, mapId: string, id: string, seq: number): Promise<Response> {
  if (!Number.isInteger(seq) || seq < 1) return new Response("Bad version", { status: 400 });
  const now = Date.now();
  const deleted = await db
    .prepare(
      `UPDATE notes SET deleted_at = ?, updated_at = ?, seq = ${NEXT_SEQ}
       WHERE id = ? AND map_id = ? AND seq = ? AND deleted_at IS NULL RETURNING *`,
    )
    .bind(now, now, id, mapId, seq)
    .first<Note>();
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

/** Lists the names of the visitors who wrote notes on the map. */
async function listVisitors(db: D1Database, mapId: string): Promise<Response> {
  const { results } = await db
    .prepare("SELECT id, name FROM visitors WHERE id IN (SELECT visitor FROM notes WHERE map_id = ?)")
    .bind(mapId)
    .all<Visitor>();
  return Response.json(results);
}

/** Sets the name a visitor's notes are shown with; the last save wins. */
async function saveVisitor(db: D1Database, id: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const name = (body as Partial<Visitor> | null)?.name;
  if (typeof name !== "string" || !name.trim() || name.trim().length > NAME_MAX_LENGTH) {
    return new Response("Bad name", { status: 400 });
  }
  const saved = await db
    .prepare(
      `INSERT INTO visitors (id, name) VALUES (?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name RETURNING id, name`,
    )
    .bind(id, name.trim())
    .first<Visitor>();
  return Response.json(saved);
}

function route(request: Request, db: D1Database, mapId: string): Promise<Response> | Response {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/map" && request.method === "DELETE") return deleteMap(db, mapId, request);
  if (pathname === "/api/notes" && request.method === "GET") {
    return listChanges(db, mapId, Number(searchParams.get("since")) || 0);
  }
  const id = NOTE_PATH.exec(pathname)?.[1];
  if (id && request.method === "PUT") return saveNote(db, mapId, id, request);
  if (id && request.method === "DELETE") return deleteNote(db, mapId, id, Number(searchParams.get("seq")));
  if (pathname === "/api/verdicts" && request.method === "GET") return listVerdicts(db, mapId);
  const kaek = VERDICT_PATH.exec(pathname)?.[1];
  if (kaek && request.method === "PUT") return saveVerdict(db, mapId, kaek, request);
  if (pathname === "/api/visitors" && request.method === "GET") return listVisitors(db, mapId);
  const visitor = VISITOR_PATH.exec(pathname)?.[1];
  if (visitor && request.method === "PUT") return saveVisitor(db, visitor, request);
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
  const map = MAP_ID.test(mapId) && (await env.DB.prepare("SELECT id FROM maps WHERE id = ?").bind(mapId).first());
  if (!map) return new Response("No such map", { status: 410 });
  return route(request, env.DB, mapId);
}

export default {
  async fetch(request, env) {
    const response = await handle(request, env);
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
} satisfies ExportedHandler<Env>;
