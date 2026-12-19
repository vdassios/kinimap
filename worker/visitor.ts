import { ENTITY_ID_RE, VISITOR_KEY_RE } from "../shared/protocol";
import { sha256 } from "./hash";
import { HttpError } from "./http";

export interface Identity {
  id: string;
  keyHash: string;
}

/** Reads the visitor id and secret key a request sends in its headers, or null when either is malformed. */
export async function parseIdentity(headers: Headers): Promise<Identity | null> {
  const id = headers.get("X-Visitor-Id") ?? "";
  const key = headers.get("X-Visitor-Key") ?? "";
  return ENTITY_ID_RE.test(id) && VISITOR_KEY_RE.test(key) ? { id, keyHash: await sha256(key) } : null;
}

/** Ties a visitor id on a map to the first key it is used with; later uses with another key change nothing. */
export const claimIdentity = (db: D1Database, mapId: string, { id, keyHash }: Identity) =>
  db
    .prepare("INSERT INTO visitor_keys (map_id, visitor, key_hash) VALUES (?, ?, ?) ON CONFLICT (map_id, visitor) DO NOTHING")
    .bind(mapId, id, keyHash);

/** Claims the visitor id if it is new on the map, then fails with 401 unless the request's key is the one it is tied to. */
export async function authorize(db: D1Database, mapId: string, identity: Identity): Promise<void> {
  const [, tied] = await db.batch<{ key_hash: string }>([
    claimIdentity(db, mapId, identity),
    db.prepare("SELECT key_hash FROM visitor_keys WHERE map_id = ? AND visitor = ?").bind(mapId, identity.id),
  ]);
  if (tied.results[0]?.key_hash !== identity.keyHash) throw new HttpError(401, "Wrong visitor key");
}
