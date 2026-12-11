import { PHOTOS_PER_MAP, type Note, type NoteInput } from "../../shared/protocol";
import type { Env } from "../env";
import { json, text } from "../http";
import { deleteNotePhotos, getPhotoResponse, putNotePhotos } from "../photos";
import { parseNoteRequest, parsePhotoIndex, parseSeq, parseSince } from "../validation";

const nextSeq = (mapParam: string) => `(SELECT COALESCE(MAX(seq), 0) + 1 FROM notes WHERE map_id = ${mapParam})`;

async function photosOnMap(db: D1Database, mapId: string): Promise<number> {
  const row = await db
    .prepare("SELECT COALESCE(SUM(photos), 0) AS count FROM notes WHERE map_id = ? AND deleted_at IS NULL")
    .bind(mapId)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

/** Returns notes changed after the `since` sequence number, oldest first; a first load skips deleted notes. */
export async function listNotes(db: D1Database, mapId: string, sinceParam: string | null): Promise<Response> {
  const since = parseSince(sinceParam);
  if (since === null) return text("Bad since", 400);
  const { results } = await db
    .prepare("SELECT * FROM notes WHERE map_id = ?2 AND seq > ?1 AND (?1 > 0 OR deleted_at IS NULL) ORDER BY seq")
    .bind(since, mapId)
    .all<Note>();
  return json(results);
}

function insertNote(db: D1Database, mapId: string, note: NoteInput, photos: number, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO notes (id, map_id, kaek, lat, lng, text, visitor, updated_at, photos, seq)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ${nextSeq("?2")}) ON CONFLICT DO NOTHING RETURNING *`,
    )
    .bind(note.id, mapId, note.kaek, note.lat, note.lng, note.text, note.visitor, now, photos);
}

function editNote(db: D1Database, mapId: string, note: NoteInput, now: number): D1PreparedStatement {
  return db
    .prepare(
      `UPDATE notes SET text = ?1, visitor = ?2, updated_at = ?3, seq = ${nextSeq("?5")}
       WHERE id = ?4 AND map_id = ?5 AND seq = ?6 AND deleted_at IS NULL AND (photos > 0 OR ?7 <> '') RETURNING *`,
    )
    .bind(note.text, note.visitor, now, note.id, mapId, note.seq, note.text);
}

/** Answers with the changed row; if nothing changed, with 409 and the current row, or 404 when there is none. */
async function answer(db: D1Database, mapId: string, id: string, changed: Note | null): Promise<Response> {
  if (changed) return json(changed);
  const current = await db.prepare("SELECT * FROM notes WHERE id = ? AND map_id = ?").bind(id, mapId).first<Note>();
  return current ? json(current, 409) : text("Not found", 404);
}

/** Adds a note with optional photos while the map has room for them, or edits its text only if it still has the edit's base `seq`. */
export async function saveNote({ DB: db, PHOTOS: photos }: Env, mapId: string, id: string, request: Request): Promise<Response> {
  const body = await parseNoteRequest(request, id);
  if (!body) return text("Bad note", 400);
  const { note } = body;
  const count = body.photos.length;
  if (count && (await photosOnMap(db, mapId)) + count > PHOTOS_PER_MAP) {
    return text("Photo limit reached", 507);
  }
  const now = Date.now();
  const save = note.seq === undefined ? insertNote(db, mapId, note, count, now) : editNote(db, mapId, note, now);
  const saved = await save.first<Note>();
  if (saved && count) await putNotePhotos(photos, mapId, id, body.photos);
  return answer(db, mapId, id, saved);
}

/** Deletes a note, and its photos, only if it still has the `seq` the deleting visitor saw. */
export async function deleteNote({ DB: db, PHOTOS: photos }: Env, mapId: string, id: string, seqParam: string | null): Promise<Response> {
  const seq = parseSeq(seqParam);
  if (seq === null) return text("Bad version", 400);
  const now = Date.now();
  const deleted = await db
    .prepare(
      `UPDATE notes SET deleted_at = ?1, updated_at = ?1, seq = ${nextSeq("?3")}
       WHERE id = ?2 AND map_id = ?3 AND seq = ?4 AND deleted_at IS NULL RETURNING *`,
    )
    .bind(now, id, mapId, seq)
    .first<Note>();
  if (deleted?.photos) await deleteNotePhotos(photos, mapId, id, deleted.photos);
  return answer(db, mapId, id, deleted);
}

export async function getPhoto(photos: R2Bucket, mapId: string, noteId: string, indexParam: string): Promise<Response> {
  const index = parsePhotoIndex(indexParam);
  return index === null ? text("Bad photo", 400) : getPhotoResponse(photos, mapId, noteId, index);
}
