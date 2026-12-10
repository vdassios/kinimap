import type { Note, NoteInput } from "../src/note";

export interface Env {
  DB: D1Database;
  MAP_KEY: string;
}

type Place = Pick<Note, "kaek" | "lat" | "lng">;

const NOTE_PATH = /^\/api\/notes\/([\w-]{1,64})$/;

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
  const { text, visitor } = fields;
  if (typeof text !== "string" || !text.trim() || typeof visitor !== "string") return null;
  const place = toPlace(fields);
  return place && { id, ...place, text, visitor };
}

/** Returns notes changed after the `since` sequence number, oldest first; a first load skips deleted notes. */
async function listChanges(db: D1Database, since: number): Promise<Response> {
  const { results } = await db
    .prepare("SELECT * FROM notes WHERE seq > ?1 AND (?1 > 0 OR deleted_at IS NULL) ORDER BY seq")
    .bind(since)
    .all<Note>();
  return Response.json(results);
}

async function saveNote(db: D1Database, id: string, request: Request): Promise<Response> {
  const note = toNote(id, await request.json().catch(() => null));
  if (!note) return new Response("Bad note", { status: 400 });
  const saved = await db
    .prepare(
      `INSERT OR REPLACE INTO notes (id, kaek, lat, lng, text, visitor, updated_at, seq, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ${NEXT_SEQ}, NULL) RETURNING *`,
    )
    .bind(note.id, note.kaek, note.lat, note.lng, note.text, note.visitor, Date.now())
    .first<Note>();
  return Response.json(saved);
}

async function deleteNote(db: D1Database, id: string): Promise<Response> {
  const now = Date.now();
  const deleted = await db
    .prepare(`UPDATE notes SET deleted_at = ?, updated_at = ?, seq = ${NEXT_SEQ} WHERE id = ? RETURNING *`)
    .bind(now, now, id)
    .first<Note>();
  return deleted ? Response.json(deleted) : new Response("Not found", { status: 404 });
}

function route(request: Request, db: D1Database): Promise<Response> | Response {
  const { pathname, searchParams } = new URL(request.url);
  if (pathname === "/api/notes" && request.method === "GET") {
    return listChanges(db, Number(searchParams.get("since")) || 0);
  }
  const id = NOTE_PATH.exec(pathname)?.[1];
  if (id && request.method === "PUT") return saveNote(db, id, request);
  if (id && request.method === "DELETE") return deleteNote(db, id);
  return new Response("Not found", { status: 404 });
}

export default {
  fetch(request, env) {
    if (request.headers.get("X-Map-Key") !== env.MAP_KEY) {
      return new Response("Unauthorized", { status: 401 });
    }
    return route(request, env.DB);
  },
} satisfies ExportedHandler<Env>;
