import { PHOTO_MAX_BYTES, THUMB_MAX_BYTES } from "../shared/protocol";

const LONG_EDGE_PX = 1600;
const JPEG_QUALITIES = [0.8, 0.65, 0.5];
const THUMB_LONG_EDGE_PX = 360;
const THUMB_QUALITIES = [0.7];

export interface PhotoSet {
  count: number;
  load: (index: number) => string | Promise<string>;
}

export interface PreparedPhoto {
  photo: Blob;
  thumb: Blob;
}

/** Draws the bitmap on a white canvas at most `longEdge` px long and returns the first JPEG quality that fits `maxBytes`. */
async function encodeJpeg(bitmap: ImageBitmap, longEdge: number, qualities: number[], maxBytes: number): Promise<Blob> {
  const scale = Math.min(1, longEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const quality of qualities) {
    const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (jpeg && jpeg.size <= maxBytes) return jpeg;
  }
  throw new Error("This photo is too large to upload.");
}

/** Redraws a picked image as an upright JPEG at most 1600 px long, plus a 360 px preview, which drops its location and other metadata. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This file isn't an image the browser can read.");
  });
  try {
    const photo = await encodeJpeg(bitmap, LONG_EDGE_PX, JPEG_QUALITIES, PHOTO_MAX_BYTES);
    const thumb = await encodeJpeg(bitmap, THUMB_LONG_EDGE_PX, THUMB_QUALITIES, THUMB_MAX_BYTES);
    return { photo, thumb };
  } finally {
    bitmap.close();
  }
}
