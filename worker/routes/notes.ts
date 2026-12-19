import { NOT_AUTHOR, PHOTOS_PER_MAP, type Note, type NoteInput } from "../../shared/protocol";
import type { Env } from "../env";
import { json, text } from "../http";
import {
  LIVE_PHOTOS,
  SITE_LIMIT_REACHED,
  SITE_PHOTO_LIMIT,
  deleteNotePhotos,
  getPhotoResponse,
  photoKey,
  putNotePhotos,
  reserveR2Writes,
  thumbKey,
} from "../photos";
import { parseNoteRequest, parsePhotoIndex, parseSeq } from "../validation";

const NOTE_COLUMNS = "id, kaek, lat, lng, text, visitor, updated_at, seq, deleted_at, photos";

/** Selects notes changed after the `since` sequence number, oldest first; a first load skips deleted notes. */
export const selectNotesSince = (db: D1Database, mapId: string, since: number) =>
  db
    .prepare(`SELECT ${NOTE_COLUMNS} FROM notes WHERE map_id = ?2 AND seq > ?1 AND (?1 > 0 OR deleted_at IS NULL) ORDER BY seq`)
    .bind(since, mapId);

const findNote = (db: D1Database, mapId: string, id: string) =>
  db.prepare(`SELECT ${NOTE_COLUMNS} FROM notes WHERE map_id = ? AND id = ?`).bind(mapId, id).first<Note>();

/** Takes the map's next seq and runs the write that uses it in one transaction; returns the written row. */
export async function writeWithNextSeq<T>(db: D1Database, mapId: string, write: D1PreparedStatement): Promise<T | undefined> {
  const [, written] = await db.batch<T>([db.prepare("UPDATE maps SET next_seq = next_seq + 1 WHERE id = ?").bind(mapId), write]);
  return written.results[0];
}

/** Explains a refused edit or delete: the note is gone, someone else wrote it, or it changed since the visitor saw it. */
function refusal(current: Note | null, visitor: string): Response {
  if (!current) return text("Not found", 404);
  return current.visitor === visitor ? json(current, 409) : text(NOT_AUTHOR, 403);
}

/** Adds a note while the map and the site have room for its photos; they go to R2 first and leave it if no row is saved. */
async function createNote(
  { DB: db, PHOTOS: bucket }: Env,
  mapId: string,
  visitor: string,
  note: NoteInput,
  photos: Uint8Array[],
  thumbs: Uint8Array[],
): Promise<Response> {
  const count = photos.length;
  if (count) {
    const existing = await findNote(db, mapId, note.id);
    if (existing) return json(existing, 409);
    await reserveR2Writes(db, 2 * count);
    await putNotePhotos(bucket, mapId, note.id, photos, thumbs);
  }
  const findOrDropPhotos = async () => {
    const current = await findNote(db, mapId, note.id);
    if (!current && count) await deleteNotePhotos(bucket, mapId, note.id, count);
    return current;
  };
  const insert = db
    .prepare(
      `INSERT INTO notes (id, map_id, kaek, lat, lng, text, visitor, updated_at, photos, seq)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, (SELECT next_seq FROM maps WHERE id = ?2)
       WHERE ?9 = 0 OR ((${LIVE_PHOTOS} AND map_id = ?2) + ?9 <= ?10 AND (${LIVE_PHOTOS}) + ?9 <= ?11)
       ON CONFLICT (map_id, id) DO NOTHING
       RETURNING ${NOTE_COLUMNS}`,
    )
    .bind(note.id, mapId, note.kaek, note.lat, note.lng, note.text, visitor, Date.now(), count, PHOTOS_PER_MAP, SITE_PHOTO_LIMIT);
  const created = await writeWithNextSeq<Note>(db, mapId, insert).catch(async (error: unknown) => {
    await findOrDropPhotos();
    throw error;
  });
  if (created) return json(created);
  const current = await findOrDropPhotos();
  if (current) return json(current, 409);
  const sitePhotos = (await db.prepare(LIVE_PHOTOS).first<number>("total")) ?? 0;
  return sitePhotos + count > SITE_PHOTO_LIMIT ? text(SITE_LIMIT_REACHED, 503) : text("Photo limit reached", 507);
}

/** Edits a note's text only for its author and only if it still has the edit's base `seq`; a note without photos keeps some text. */
async function editNote(db: D1Database, mapId: string, visitor: string, note: NoteInput, seq: number): Promise<Response> {
  const update = db
    .prepare(
      `UPDATE notes SET text = ?1, updated_at = ?2, seq = (SELECT next_seq FROM maps WHERE id = ?3)
       WHERE map_id = ?3 AND id = ?4 AND seq = ?5 AND visitor = ?6 AND deleted_at IS NULL AND (photos > 0 OR ?1 <> '')
       RETURNING ${NOTE_COLUMNS}`,
    )
    .bind(note.text, Date.now(), mapId, note.id, seq, visitor);
  const edited = await writeWithNextSeq<Note>(db, mapId, update);
  if (edited) return json(edited);
  const current = await findNote(db, mapId, note.id);
  const unchanged = current?.visitor === visitor && current.seq === seq && current.deleted_at === null;
  return unchanged && note.text === "" && current.photos === 0 ? text("Bad note", 400) : refusal(current, visitor);
}

export async function saveNote(env: Env, mapId: string, visitor: string, id: string, request: Request): Promise<Response> {
  const body = await parseNoteRequest(request, id);
  if (!body) return text("Bad note", 400);
  const { note, photos, thumbs } = body;
  return note.seq === undefined ? createNote(env, mapId, visitor, note, photos, thumbs) : editNote(env.DB, mapId, visitor, note, note.seq);
}

/** Deletes a note only for its author and only if it still has the `seq` they saw, then its photos. */
export async function deleteNote(
  { DB: db, PHOTOS: bucket }: Env,
  mapId: string,
  visitor: string,
  id: string,
  seqParam: string | null,
): Promise<Response> {
  const seq = parseSeq(seqParam);
  if (seq === null) return text("Bad version", 400);
  const update = db
    .prepare(
      `UPDATE notes SET deleted_at = ?1, updated_at = ?1, seq = (SELECT next_seq FROM maps WHERE id = ?2)
       WHERE map_id = ?2 AND id = ?3 AND seq = ?4 AND visitor = ?5 AND deleted_at IS NULL RETURNING ${NOTE_COLUMNS}`,
    )
    .bind(Date.now(), mapId, id, seq, visitor);
  const deleted = await writeWithNextSeq<Note>(db, mapId, update);
  if (!deleted) return refusal(await findNote(db, mapId, id), visitor);
  if (deleted.photos) await deleteNotePhotos(bucket, mapId, id, deleted.photos).catch((error: unknown) => console.error(error));
  return json(deleted);
}

/** Serves a photo, or its preview when `thumb` is set; a photo saved before previews existed serves itself as its preview. */
export async function getPhoto(photos: R2Bucket, mapId: string, noteId: string, indexParam: string, thumb: boolean): Promise<Response> {
  const index = parsePhotoIndex(indexParam);
  if (index === null) return text("Bad photo", 400);
  const full = photoKey(mapId, noteId, index);
  return getPhotoResponse(photos, thumb ? [thumbKey(mapId, noteId, index), full] : [full]);
}
