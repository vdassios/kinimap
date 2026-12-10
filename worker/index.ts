export interface Env {
  DB: D1Database;
  MAP_KEY: string;
}

interface Note {
  id: string;
  kaek: string | null;
  lat: number | null;
  lng: number | null;
  text: string;
  visitor: string;
  updated_at: number;
}

type Place = Pick<Note, "kaek" | "lat" | "lng">;

const NOTE_PATH = /^\/api\/notes\/([\w-]{1,64})$/;

/** Returns where a note sits: on a parcel (kaek only) or on the map (lat and lng only). */
function toPlace({ kaek = null, lat = null, lng = null }: Record<string, unknown>): Place | null {
  if (typeof kaek === "string" && lat === null && lng === null) return { kaek, lat, lng };
  if (kaek === null && typeof lat === "number" && typeof lng === "number") return { kaek, lat, lng };
  return null;
}

function toNote(id: string, body: unknown): Note | null {
  if (typeof body !== "object" || body === null) return null;
  const fields = body as Record<string, unknown>;
  const { text, visitor } = fields;
  if (typeof text !== "string" || !text.trim() || typeof visitor !== "string") return null;
  const place = toPlace(fields);
  return place && { id, ...place, text, visitor, updated_at: Date.now() };
}

async function listNotes(db: D1Database): Promise<Response> {
  const { results } = await db.prepare("SELECT * FROM notes ORDER BY updated_at").all<Note>();
  return Response.json(results);
}

async function saveNote(db: D1Database, id: string, request: Request): Promise<Response> {
  const note = toNote(id, await request.json().catch(() => null));
  if (!note) return new Response("Bad note", { status: 400 });
  await db
    .prepare("INSERT OR REPLACE INTO notes (id, kaek, lat, lng, text, visitor, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(note.id, note.kaek, note.lat, note.lng, note.text, note.visitor, note.updated_at)
    .run();
  return Response.json(note);
}

async function deleteNote(db: D1Database, id: string): Promise<Response> {
  await db.prepare("DELETE FROM notes WHERE id = ?").bind(id).run();
  return new Response(null, { status: 204 });
}

function route(request: Request, db: D1Database): Promise<Response> | Response {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/notes" && request.method === "GET") return listNotes(db);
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
