import { VERDICTS, type ParcelVerdict } from "../../shared/protocol";
import { json, text } from "../http";

export async function listVerdicts(db: D1Database, mapId: string): Promise<Response> {
  const { results } = await db
    .prepare("SELECT kaek, verdict, updated_at, visitor FROM verdicts WHERE map_id = ?")
    .bind(mapId)
    .all<ParcelVerdict>();
  return json(results);
}

/** Sets a parcel's verdict, or clears it with `null`, and records who changed it when; the last save wins. */
export async function saveVerdict(db: D1Database, mapId: string, kaek: string, request: Request): Promise<Response> {
  const body = await request.json().catch(() => null);
  const { verdict, visitor } = (body as Partial<ParcelVerdict> | null) ?? {};
  if (verdict !== null && !VERDICTS.includes(verdict as never)) return text("Bad verdict", 400);
  if (typeof visitor !== "string") return text("Bad visitor", 400);
  const saved = await db
    .prepare(
      `INSERT INTO verdicts (map_id, kaek, verdict, updated_at, visitor) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (map_id, kaek) DO UPDATE SET
         verdict = excluded.verdict, updated_at = excluded.updated_at, visitor = excluded.visitor
       RETURNING kaek, verdict, updated_at, visitor`,
    )
    .bind(mapId, kaek, verdict, Date.now(), visitor)
    .first<ParcelVerdict>();
  return json(saved);
}
