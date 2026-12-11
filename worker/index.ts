import { API_VERSION, NAME_MAX_LENGTH, VERDICTS, type Note, type NoteInput, type ParcelVerdict, type Visitor } from "../src/note";

export interface Env {
  DB: D1Database;
  MAP_KEY: string;
}

type Place = Pick<Note, "kaek" | "lat" | "lng">;

const NOTE_PATH = /^\/api\/notes\/([\w-]{1,64})$/;
const VERDICT_PATH = /^\/api\/verdicts\/([\w-]{1,64})$/;
const VISITOR_PATH = /^\/api\/visitors\/([\w-]{1,64})$/;

const NEXT_SEQ = "(SELECT COALESCE(MAX(seq), 0) + 1 FROM notes)";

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
async function listChanges(db: D1Database, since: number): Promise<Response> {
  const { results } = await db
    .prepare("SELECT * FROM notes WHERE seq > ?1 AND (?1 > 0 OR deleted_at IS NULL) ORDER BY seq")
    .bind(since)
    .all<Note>();
  return Response.json(results);
}

function insertNote(db: D1Database, note: NoteInput, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO notes (id, kaek, lat, lng, text, visitor, updated_at, seq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ${NEXT_SEQ}) ON CONFLICT DO NOTHING RETURNING *`,
    )
    .bind(note.id, note.kaek, note.lat, note.lng, note.text, note.visitor, now);
}

function editNote(db: D1Database, note: NoteInput, now: number): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE notes SET text = ?, visitor = ?, updated_at = ?, seq = ${NEXT_SEQ}
       WHERE id = ? AND seq = ? AND deleted_at IS NULL RETURNING *`,
    )
    .bind(note.text, note.visitor, now, note.id, note.seq);
}

/** Answers with the changed row; if nothing changed, with 409 and the current row, or 404 when there is none. */
async function answer(db: D1Database, id: string, changed: Note | null): Promise<Response> {
  if (changed) return Response.json(changed);
  const current = await db.prepare("SELECT * FROM notes WHERE id = ?").bind(id).first<Note>();
  return current ? Response.json(current, { status: 409 }) : new Response("Not found", { status: 404 });
}

/** Adds a note, or edits it only if it still has the edit's base `seq`. */
async function saveNote(db: D1Database, id: string, request: Request): Promise<Response> {
  const note = toNote(id, await request.json().catch(() => null));
  if (!note) return new Response("Bad note", { status: 400 });
  const save = note.seq === undefined ? insertNote : editNote;
  return answer(db, id, await save(db, note, Date.now()).first<Note>());
}

/** Deletes a note only if it still has the `seq` the deleting visitor saw. */
async function deleteNote(db: D1Database, id: string, seq: number): Promise<Response> {
  if (!Number.isInteger(seq) || seq < 1) return new Response("Bad version", { status: 400 });
  const now = Date.now();
  const deleted = await db
    .prepare(
      `UPDATE notes SET deleted_at = ?, updated_at = ?, seq = ${NEXT_SEQ}
       WHERE id = ? AND seq = ? AND deleted_at IS NULL RETURNING *`,
    )
    .bind(now, now, id, seq)
    .first<Note>();
  return answer(db, id, deleted);
}

async function listVerdicts(db: D1Database): Promise<Response> {
  const { results } = await db.prepare("SELECT kaek, verdict FROM verdicts").all<ParcelVerdict>();
  return Response.json(results);
}

/** Sets a parcel's verdict, or clears it with `null`; the last save wins. */
async function saveVerdict(db: D1Database, kaek: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const verdict = (body as Partial<ParcelVerdict> | null)?.verdict;
  if (verdict !== null && !VERDICTS.includes(verdict as never)) return new Response("Bad verdict", { status: 400 });
  const saved = await db
    .prepare(
      `INSERT INTO verdicts (kaek, verdict) VALUES (?, ?)
       ON CONFLICT (kaek) DO UPDATE SET verdict = excluded.verdict RETURNING kaek, verdict`,
    )
    .bind(kaek, verdict)
    .first<ParcelVerdict>();
  return Response.json(saved);
}

/** Lists the names of the visitors who wrote notes. */
async function listVisitors(db: D1Database): Promise<Response> {
  const { results } = await db
    .prepare("SELECT id, name FROM visitors WHERE id IN (SELECT visitor FROM notes)")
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

function route(request: Request, db: D1Database): Promise<Response> | Response {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/notes" && request.method === "GET") {
    return listChanges(db, Number(searchParams.get("since")) || 0);
  }
  const id = NOTE_PATH.exec(pathname)?.[1];
  if (id && request.method === "PUT") return saveNote(db, id, request);
  if (id && request.method === "DELETE") return deleteNote(db, id, Number(searchParams.get("seq")));
  if (pathname === "/api/verdicts" && request.method === "GET") return listVerdicts(db);
  const kaek = VERDICT_PATH.exec(pathname)?.[1];
  if (kaek && request.method === "PUT") return saveVerdict(db, kaek, request);
  if (pathname === "/api/visitors" && request.method === "GET") return listVisitors(db);
  const visitor = VISITOR_PATH.exec(pathname)?.[1];
  if (visitor && request.method === "PUT") return saveVisitor(db, visitor, request);
  return new Response("Not found", { status: 404 });
}

export default {
  fetch(request, env) {
    if (request.headers.get("X-Map-Key") !== env.MAP_KEY) {
      return new Response("Unauthorized", { status: 401 });
    }
    if (request.headers.get("X-Api-Version") !== String(API_VERSION)) {
      return new Response("Reload the page", { status: 426 });
    }
    return route(request, env.DB);
  },
} satisfies ExportedHandler<Env>;
