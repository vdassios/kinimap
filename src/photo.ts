import { PHOTO_MAX_BYTES } from "../shared/protocol";

const LONG_EDGE_PX = 1600;
const JPEG_QUALITIES = [0.8, 0.65, 0.5];

/** Redraws a picked image as an upright JPEG at most 1600 px long, which drops its location and other metadata. */
export async function preparePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("This file isn't an image the browser can read.");
  });
  try {
    const scale = Math.min(1, LONG_EDGE_PX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of JPEG_QUALITIES) {
      const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (photo && photo.size <= PHOTO_MAX_BYTES) return photo;
    }
    throw new Error("This photo is too large to upload.");
  } finally {
    bitmap.close();
  }
}
