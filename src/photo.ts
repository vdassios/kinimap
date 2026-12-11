import { PHOTO_MAX_BYTES } from "../shared/protocol";

const LONG_EDGE_PX = 1600;
const JPEG_QUALITY = 0.8;

/** Redraws a picked image as an upright JPEG at most 1600 px long, which drops its location and other metadata. */
export async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This file isn't an image the browser can read.");
  });
  const scale = Math.min(1, LONG_EDGE_PX / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
  if (!photo || photo.size > PHOTO_MAX_BYTES) throw new Error("This photo is too large to upload.");
  return photo;
}
