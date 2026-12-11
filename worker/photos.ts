import { PHOTO_MAX_BYTES } from "../shared/protocol";
import { text } from "./http";
import { stripJpegMetadata } from "./jpeg";

const photoKey = (mapId: string, noteId: string, index: number) => `${mapId}/${noteId}/${index}`;

/** Returns the uploaded JPEGs stripped of metadata, or null when one is too large or not a JPEG. */
export async function readPhotos(files: (File | string)[]): Promise<Uint8Array[] | null> {
  const photos: Uint8Array[] = [];
  for (const file of files) {
    if (!(file instanceof File) || file.size > PHOTO_MAX_BYTES) return null;
    const photo = stripJpegMetadata(new Uint8Array(await file.arrayBuffer()));
    if (!photo) return null;
    photos.push(photo);
  }
  return photos;
}

export async function putNotePhotos(bucket: R2Bucket, mapId: string, noteId: string, photos: Uint8Array[]): Promise<void> {
  await Promise.all(
    photos.map((photo, index) => bucket.put(photoKey(mapId, noteId, index), photo, { httpMetadata: { contentType: "image/jpeg" } })),
  );
}

export async function deleteNotePhotos(bucket: R2Bucket, mapId: string, noteId: string, count: number): Promise<void> {
  await bucket.delete(Array.from({ length: count }, (_, index) => photoKey(mapId, noteId, index)));
}

export async function deleteMapPhotos(bucket: R2Bucket, mapId: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const listed = await bucket.list({ prefix: `${mapId}/`, cursor });
    if (listed.objects.length) await bucket.delete(listed.objects.map((object) => object.key));
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
}

/** Serves a note's photo so the browser shows it only as an image and keeps it, since it never changes. */
export async function getPhotoResponse(bucket: R2Bucket, mapId: string, noteId: string, index: number): Promise<Response> {
  const photo = await bucket.get(photoKey(mapId, noteId, index));
  if (!photo) return text("Not found", 404);
  return new Response(photo.body, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
