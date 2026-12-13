import { HttpError, text } from "./http";

export const SITE_PHOTO_LIMIT = 9_000;
export const DAILY_R2_WRITE_LIMIT = 25_000;
export const SITE_LIMIT_REACHED = "Site photo limit reached";

export const LIVE_PHOTOS = "SELECT COALESCE(SUM(photos), 0) AS total FROM notes WHERE deleted_at IS NULL AND photos > 0";

/** Counts `writes` against today's UTC budget of billable R2 operations, or throws 503 when they don't fit. */
export async function reserveR2Writes(db: D1Database, writes: number): Promise<void> {
  const reserved = await db
    .prepare(
      `INSERT INTO r2_writes (day, count) VALUES (date('now'), ?1)
       ON CONFLICT (day) DO UPDATE SET count = count + ?1 WHERE count + ?1 <= ?2
       RETURNING count`,
    )
    .bind(writes, DAILY_R2_WRITE_LIMIT)
    .first();
  if (!reserved) throw new HttpError(503, SITE_LIMIT_REACHED);
}

export const photoKey = (mapId: string, noteId: string, index: number) => `${mapId}/${noteId}/${index}`;
export const thumbKey = (mapId: string, noteId: string, index: number) => `${photoKey(mapId, noteId, index)}/thumb`;

const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

/** Returns the uploaded JPEGs, or null when one is over `maxBytes` or doesn't start like a JPEG. */
export async function readPhotos(files: (File | string)[], maxBytes: number): Promise<Uint8Array[] | null> {
  const photos: Uint8Array[] = [];
  for (const file of files) {
    if (!(file instanceof File) || file.size > maxBytes) return null;
    const photo = new Uint8Array(await file.arrayBuffer());
    if (!isJpeg(photo)) return null;
    photos.push(photo);
  }
  return photos;
}

export async function putNotePhotos(
  bucket: R2Bucket,
  mapId: string,
  noteId: string,
  photos: Uint8Array[],
  thumbs: Uint8Array[],
): Promise<void> {
  const put = (key: string, jpeg: Uint8Array) => bucket.put(key, jpeg, { httpMetadata: { contentType: "image/jpeg" } });
  await Promise.all([
    ...photos.map((photo, index) => put(photoKey(mapId, noteId, index), photo)),
    ...thumbs.map((thumb, index) => put(thumbKey(mapId, noteId, index), thumb)),
  ]);
}

export async function deleteNotePhotos(bucket: R2Bucket, mapId: string, noteId: string, count: number): Promise<void> {
  const indexes = Array.from({ length: count }, (_, index) => index);
  await bucket.delete(indexes.flatMap((index) => [photoKey(mapId, noteId, index), thumbKey(mapId, noteId, index)]));
}

export async function deleteMapPhotos(db: D1Database, bucket: R2Bucket, mapId: string): Promise<void> {
  let cursor: string | undefined;
  do {
    await reserveR2Writes(db, 1);
    const listed = await bucket.list({ prefix: `${mapId}/`, cursor });
    if (listed.objects.length) await bucket.delete(listed.objects.map((object) => object.key));
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
}

/** Serves the first of `keys` that exists, so the browser shows it only as an image and keeps it, since it never changes. */
export async function getPhotoResponse(bucket: R2Bucket, keys: string[]): Promise<Response> {
  for (const key of keys) {
    const photo = await bucket.get(key);
    if (!photo) continue;
    return new Response(photo.body, {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  }
  return text("Not found", 404);
}
