import type { ParcelVerdict } from "../../shared/protocol";
import { json, text } from "../http";
import { parseJsonBody, parseVerdict } from "../validation";

export const selectVerdicts = (db: D1Database, mapId: string) =>
  db.prepare("SELECT kaek, verdict, updated_at, visitor FROM verdicts WHERE map_id = ?").bind(mapId);

export async function listVerdicts(db: D1Database, mapId: string): Promise<Response> {
  return json((await selectVerdicts(db, mapId).all<ParcelVerdict>()).results);
}

/** Sets a parcel's verdict, or clears it with `null`, and records who changed it when; the last save wins. */
export async function saveVerdict(db: D1Database, mapId: string, kaek: string, request: Request): Promise<Response> {
  const input = parseVerdict(kaek, await parseJsonBody(request));
  if (!input) return text("Bad verdict", 400);
  const saved = await db
    .prepare(
      `INSERT INTO verdicts (map_id, kaek, verdict, updated_at, visitor) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (map_id, kaek) DO UPDATE SET
         verdict = excluded.verdict, updated_at = excluded.updated_at, visitor = excluded.visitor
       RETURNING kaek, verdict, updated_at, visitor`,
    )
    .bind(mapId, input.kaek, input.verdict, Date.now(), input.visitor)
    .first<ParcelVerdict>();
  return json(saved);
}
