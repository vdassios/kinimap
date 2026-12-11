import type { Visitor } from "../../shared/protocol";
import { json, text } from "../http";
import { parseJsonBody, parseName } from "../validation";

/** Selects the names visitors gave themselves on the map. */
export const selectVisitors = (db: D1Database, mapId: string) => db.prepare("SELECT id, name FROM visitors WHERE map_id = ?").bind(mapId);

export async function listVisitors(db: D1Database, mapId: string): Promise<Response> {
  return json((await selectVisitors(db, mapId).all<Visitor>()).results);
}

/** Sets the name a visitor's notes are shown with on the map; the last save wins. */
export async function saveVisitor(db: D1Database, mapId: string, id: string, request: Request): Promise<Response> {
  const name = parseName(await parseJsonBody(request));
  if (!name) return text("Bad name", 400);
  const saved = await db
    .prepare(
      `INSERT INTO visitors (map_id, id, name) VALUES (?, ?, ?)
       ON CONFLICT (map_id, id) DO UPDATE SET name = excluded.name RETURNING id, name`,
    )
    .bind(mapId, id, name)
    .first<Visitor>();
  return json(saved);
}
