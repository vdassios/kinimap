import type { Visitor } from "../../shared/protocol";
import { json, text } from "../http";
import { parseJsonBody, parseName } from "../validation";

/** Selects the names visitors gave themselves on the map. */
export const selectVisitors = (db: D1Database, mapId: string) => db.prepare("SELECT id, name FROM visitors WHERE map_id = ?").bind(mapId);

/** Sets the name a visitor's notes are shown with on the map, unless another visitor there already uses it, ignoring case. */
export async function saveVisitor(db: D1Database, mapId: string, visitor: string, request: Request): Promise<Response> {
  const name = parseName(await parseJsonBody(request));
  if (!name) return text("Bad name", 400);
  const saved = await db
    .prepare(
      `INSERT INTO visitors (map_id, id, name)
       SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM visitors WHERE map_id = ?1 AND id <> ?2 AND name = ?3 COLLATE NOCASE)
       ON CONFLICT (map_id, id) DO UPDATE SET name = excluded.name RETURNING id, name`,
    )
    .bind(mapId, visitor, name)
    .first<Visitor>();
  return saved ? json(saved) : text("Name taken", 422);
}
