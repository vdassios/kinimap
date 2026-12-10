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

const NOTE_PATH = /^\/api\/notes\/([\w-]{1,64})$/;

/** Returns a stored note when the body is a parcel tag (kaek) or a map marker (lat and lng). */
function toNote(id: string, body: unknown): Note | null {
  if (typeof body !== "object" || body === null) return null;
  const { kaek = null, lat = null, lng = null, text, visitor } = body as Record<string, unknown>;
  if (typeof text !== "string" || !text.trim() || typeof visitor !== "string") return null;
  const onParcel = typeof kaek === "string" && lat === null && lng === null;
  const onMap = kaek === null && typeof lat === "number" && typeof lng === "number";
  if (!onParcel && !onMap) return null;
  return { id, kaek, lat, lng, text, visitor, updated_at: Date.now() } as Note;
}

export default {
  async fetch(request, env): Promise<Response> {
    if (request.headers.get("X-Map-Key") !== env.MAP_KEY) {
      return new Response("Unauthorized", { status: 401 });
    }
    const { pathname } = new URL(request.url);
    if (pathname === "/api/notes" && request.method === "GET") {
      const { results } = await env.DB.prepare("SELECT * FROM notes ORDER BY updated_at").all<Note>();
      return Response.json(results);
    }
    const id = NOTE_PATH.exec(pathname)?.[1];
    if (id && request.method === "PUT") {
      const note = toNote(id, await request.json().catch(() => null));
      if (!note) return new Response("Bad note", { status: 400 });
      await env.DB.prepare("INSERT OR REPLACE INTO notes VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(note.id, note.kaek, note.lat, note.lng, note.text, note.visitor, note.updated_at)
        .run();
      return Response.json(note);
    }
    if (id && request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM notes WHERE id = ?").bind(id).run();
      return new Response(null, { status: 204 });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
