import { NAME_MAX_LENGTH, type Visitor } from "../../shared/protocol";
import { json, text } from "../http";

/** Lists the names visitors gave themselves on the map. */
export async function listVisitors(db: D1Database, mapId: string): Promise<Response> {
  const { results } = await db.prepare("SELECT id, name FROM visitors WHERE map_id = ?").bind(mapId).all<Visitor>();
  return json(results);
}

/** Sets the name a visitor's notes are shown with on the map; the last save wins. */
export async function saveVisitor(db: D1Database, mapId: string, id: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const name = (body as Partial<Visitor> | null)?.name;
  if (typeof name !== "string" || !name.trim() || name.trim().length > NAME_MAX_LENGTH) {
    return text("Bad name", 400);
  }
  const saved = await db
    .prepare(
      `INSERT INTO visitors (map_id, id, name) VALUES (?, ?, ?)
       ON CONFLICT (map_id, id) DO UPDATE SET name = excluded.name RETURNING id, name`,
    )
    .bind(mapId, id, name.trim())
    .first<Visitor>();
  return json(saved);
}
