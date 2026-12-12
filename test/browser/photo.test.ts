import { afterEach, describe, expect, it, vi } from "vitest";
import { PHOTO_MAX_BYTES } from "../../shared/protocol";
import { preparePhoto } from "../../src/photo";

function stubImage(width: number, height: number, sizeAtQuality: (quality: number) => number) {
  const bitmap = { width, height, close: vi.fn() };
  const canvases: { width: number; height: number }[] = [];
  let getContext = () => ({ fillRect() {}, drawImage() {} });
  const createElement = () => {
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => getContext(),
      toBlob: (done: (blob: Blob) => void, _type: string, quality: number) => done(new Blob([new Uint8Array(sizeAtQuality(quality))])),
    };
    canvases.push(canvas);
    return canvas;
  };
  vi.stubGlobal("createImageBitmap", async () => bitmap);
  vi.stubGlobal("document", { createElement });
  return {
    bitmap,
    canvases,
    failDrawing: (error: Error) => {
      getContext = () => {
        throw error;
      };
    },
  };
}

const file = new File([], "photo.png");

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("preparePhoto", () => {
  it("retries the photo at a lower quality when the first encoding is too large, and encodes the preview at 0.7", async () => {
    stubImage(4000, 3000, (quality) => (quality === 0.8 ? PHOTO_MAX_BYTES + 1 : quality * 1000));
    const { photo, thumb } = await preparePhoto(file);
    expect([photo.size, thumb.size]).toEqual([650, 700]);
  });

  it("rejects a photo that is too large at every quality", async () => {
    stubImage(4000, 3000, () => PHOTO_MAX_BYTES + 1);
    await expect(preparePhoto(file)).rejects.toThrow("This photo is too large to upload.");
  });

  it("closes the bitmap when drawing fails", async () => {
    const { bitmap, failDrawing } = stubImage(4000, 3000, () => 1000);
    failDrawing(new Error("Out of memory"));
    await expect(preparePhoto(file)).rejects.toThrow("Out of memory");
    expect(bitmap.close).toHaveBeenCalled();
  });

  it("keeps both sides of an extremely narrow photo and its preview at least 1 px", async () => {
    const { canvases } = stubImage(1, 10000, () => 1000);
    await preparePhoto(file);
    expect(canvases.map(({ width, height }) => [width, height])).toEqual([
      [1, 1600],
      [1, 360],
    ]);
  });
});
