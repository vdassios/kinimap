const START_OF_SCAN = 0xda;
const COMMENT = 0xfe;

const isMetadata = (marker: number) => (marker >= 0xe1 && marker <= 0xef) || marker === COMMENT;

function endOfImage(bytes: Uint8Array, from: number): number {
  for (let index = from; index + 1 < bytes.length; index++) {
    if (bytes[index] === 0xff && bytes[index + 1] === 0xd9) return index + 2;
  }
  return -1;
}

/**
 * Returns the JPEG without its EXIF, XMP, ICC, and comment segments or bytes after its end,
 * or null when the bytes are not a complete JPEG.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    if (marker === START_OF_SCAN) {
      const end = endOfImage(bytes, offset + 2);
      if (end < 0) return null;
      kept.push(bytes.subarray(offset, end));
      const clean = new Uint8Array(kept.reduce((total, part) => total + part.length, 0));
      let at = 0;
      for (const part of kept) {
        clean.set(part, at);
        at += part.length;
      }
      return clean;
    }
    const end = offset + 2 + ((bytes[offset + 2] << 8) | bytes[offset + 3]);
    if (end > bytes.length) return null;
    if (!isMetadata(marker)) kept.push(bytes.subarray(offset, end));
    offset = end;
  }
  return null;
}
