import type { ParcelVerdict } from "../../shared/protocol";
import { json, text } from "../http";
import { parseJsonBody, parseVerdict } from "../validation";
import { writeWithNextSeq } from "./notes";

/** Selects the verdicts set or cleared after the `since` sequence number, oldest first. */
export const selectVerdictsSince = (db: D1Database, mapId: string, since: number) =>
  db.prepare("SELECT kaek, verdict, updated_at, visitor, seq FROM verdicts WHERE map_id = ? AND seq > ? ORDER BY seq").bind(mapId, since);

/** Sets a parcel's verdict, or clears it with `null`, and records who changed it when; the last save wins. */
export async function saveVerdict(db: D1Database, mapId: string, visitor: string, kaek: string, request: Request): Promise<Response> {
  const input = parseVerdict(kaek, await parseJsonBody(request));
  if (!input) return text("Bad verdict", 400);
  const upsert = db
    .prepare(
      `INSERT INTO verdicts (map_id, kaek, verdict, updated_at, visitor, seq)
       VALUES (?1, ?2, ?3, ?4, ?5, (SELECT next_seq FROM maps WHERE id = ?1))
       ON CONFLICT (map_id, kaek) DO UPDATE SET
         verdict = excluded.verdict, updated_at = excluded.updated_at, visitor = excluded.visitor, seq = excluded.seq
       RETURNING kaek, verdict, updated_at, visitor, seq`,
    )
    .bind(mapId, input.kaek, input.verdict, Date.now(), visitor);
  return json(await writeWithNextSeq<ParcelVerdict>(db, mapId, upsert));
}
