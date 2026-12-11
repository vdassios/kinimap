import { afterEach, describe, expect, it, vi } from "vitest";
import { PHOTO_MAX_BYTES } from "../../shared/protocol";
import { preparePhoto } from "../../src/photo";

function stubImage(width: number, height: number, sizeAtQuality: (quality: number) => number) {
  const bitmap = { width, height, close: vi.fn() };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ fillRect() {}, drawImage() {} }),
    toBlob: (done: (blob: Blob) => void, _type: string, quality: number) => done(new Blob([new Uint8Array(sizeAtQuality(quality))])),
  };
  vi.stubGlobal("createImageBitmap", async () => bitmap);
  vi.stubGlobal("document", { createElement: () => canvas });
  return { bitmap, canvas };
}

const file = new File([], "photo.png");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("preparePhoto", () => {
  it("retries at a lower quality when the first encoding is too large", async () => {
    stubImage(4000, 3000, (quality) => (quality > 0.5 ? PHOTO_MAX_BYTES + 1 : 1000));
    expect((await preparePhoto(file)).size).toBe(1000);
  });

  it("rejects a photo that is too large at every quality", async () => {
    stubImage(4000, 3000, () => PHOTO_MAX_BYTES + 1);
    await expect(preparePhoto(file)).rejects.toThrow("This photo is too large to upload.");
  });

  it("closes the bitmap when drawing fails", async () => {
    const { bitmap, canvas } = stubImage(4000, 3000, () => 1000);
    canvas.getContext = () => {
      throw new Error("Out of memory");
    };
    await expect(preparePhoto(file)).rejects.toThrow("Out of memory");
    expect(bitmap.close).toHaveBeenCalled();
  });

  it("keeps both sides of an extremely narrow image at least 1 px", async () => {
    const { canvas } = stubImage(1, 10000, () => 1000);
    await preparePhoto(file);
    expect([canvas.width, canvas.height]).toEqual([1, 1600]);
  });
});
