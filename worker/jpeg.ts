const START_OF_IMAGE = 0xd8;
const END_OF_IMAGE = 0xd9;
const START_OF_SCAN = 0xda;
const APP0 = 0xe0;
const COMMENT = 0xfe;
const JFIF = [0x4a, 0x46, 0x49, 0x46, 0x00];

const isFrame = (marker: number) => marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
const isTable = (marker: number) => [0xc4, 0xcc, 0xdb, 0xdc, 0xdd].includes(marker);
const isMetadata = (marker: number) => (marker >= APP0 && marker <= 0xef) || marker === COMMENT;
const isBareJfif = (segment: Uint8Array) =>
  segment[1] === APP0 &&
  segment.length === 18 &&
  JFIF.every((byte, index) => segment[4 + index] === byte) &&
  segment[16] === 0 &&
  segment[17] === 0;

function nextMarker(bytes: Uint8Array, from: number): number {
  for (let index = from; index < bytes.length; index++) {
    if (bytes[index] !== 0xff) continue;
    let next = index + 1;
    while (bytes[next] === 0xff) next++;
    if (next >= bytes.length) return -1;
    if (bytes[next] !== 0x00 && (bytes[next] < 0xd0 || bytes[next] > 0xd7)) return index;
    index = next;
  }
  return -1;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}

/**
 * Returns the JPEG with only its frame, table, scan, and bare JFIF segments, cut at its end,
 * or null when the bytes are not a structurally valid JPEG.
 */
export function stripJpegMetadata(bytes: Uint8Array): Uint8Array | null {
  if (bytes[0] !== 0xff || bytes[1] !== START_OF_IMAGE) return null;
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let hasFrame = false;
  let hasScan = false;
  let offset = 2;
  while (bytes[offset] === 0xff) {
    while (bytes[offset + 1] === 0xff) offset++;
    const marker = bytes[offset + 1];
    if (marker === END_OF_IMAGE) {
      if (!hasFrame || !hasScan) return null;
      kept.push(bytes.subarray(offset, offset + 2));
      return concat(kept);
    }
    if (offset + 4 > bytes.length) return null;
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    const segment = bytes.subarray(offset, end);
    if (marker === START_OF_SCAN) {
      if (!hasFrame) return null;
      hasScan = true;
      const scanEnd = nextMarker(bytes, end);
      if (scanEnd < 0) return null;
      kept.push(bytes.subarray(offset, scanEnd));
      offset = scanEnd;
      continue;
    }
    if (isFrame(marker) || isTable(marker) || isBareJfif(segment)) kept.push(segment);
    else if (!isMetadata(marker)) return null;
    hasFrame ||= isFrame(marker);
    offset = end;
  }
  return null;
}
