import type { CreatedMap } from "../../shared/protocol";
import type { Env } from "../env";
import { json, text } from "../http";
import { deleteMapPhotos } from "../photos";
import { parseJsonBody, parseToken } from "../validation";

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}

/** Creates an empty map; its deletion token is returned once and stored only as a hash. */
export async function createMap(db: D1Database): Promise<Response> {
  const id = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const token = toHex(crypto.getRandomValues(new Uint8Array(32)));
  await db
    .prepare("INSERT INTO maps (id, token_hash, created_at) VALUES (?, ?, ?)")
    .bind(id, await sha256(token), Date.now())
    .run();
  return json({ id, token } satisfies CreatedMap, 201);
}

/** Deletes a map's photos and then the map, and through foreign keys its notes, verdicts, and visitors, when the token matches. */
export async function deleteMap({ DB: db, PHOTOS: photos }: Env, mapId: string, request: Request): Promise<Response> {
  const token = parseToken(await parseJsonBody(request));
  if (!token) return text("Bad token", 400);
  const tokenHash = await sha256(token);
  const map = await db.prepare("SELECT id FROM maps WHERE id = ? AND token_hash = ?").bind(mapId, tokenHash).first();
  if (!map) return text("Wrong token", 403);
  await deleteMapPhotos(db, photos, mapId);
  const deleted = await db
    .prepare("DELETE FROM maps WHERE id = ? AND token_hash = ? RETURNING id")
    .bind(mapId, tokenHash)
    .first<{ id: string }>();
  return deleted ? json(deleted) : text("Wrong token", 403);
}
