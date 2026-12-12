import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MAP_ID = "0123456789abcdef0123456789abcdef";
const OTHER_MAP_ID = "fedcba9876543210fedcba9876543210";

let fetch: ReturnType<typeof vi.fn<(url: string) => Promise<Response>>>;
let revoked: string[];

async function openMap() {
  vi.resetModules();
  const location = { hash: `#${MAP_ID}`, pathname: "/", origin: "https://example.test", reload: vi.fn() };
  vi.stubGlobal("location", location);
  vi.stubGlobal("history", { replaceState: vi.fn(), pushState: vi.fn() });
  const notes = await import("../../src/notes.svelte");
  notes.initFromLocation();
  const { loadPhoto } = await import("../../src/photoCache");
  const openOtherMap = () => {
    location.hash = `#${OTHER_MAP_ID}`;
    notes.initFromLocation();
  };
  return { loadPhoto, openOtherMap };
}

beforeEach(() => {
  fetch = vi.fn(async (_url: string) => new Response(new Blob(["jpeg"])));
  vi.stubGlobal("fetch", fetch);
  revoked = [];
  let created = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:${++created}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => revoked.push(url));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("photo cache", () => {
  it("fetches a photo once when it loads twice at the same time", async () => {
    const { loadPhoto } = await openMap();

    const urls = await Promise.all([loadPhoto("note", 0, "thumb"), loadPhoto("note", 0, "thumb")]);

    expect(urls).toEqual(["blob:1", "blob:1"]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("fetches a photo again after a failed load", async () => {
    fetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
    const { loadPhoto } = await openMap();

    await expect(loadPhoto("note", 0, "thumb")).rejects.toThrow("The server answered 500.");
    await expect(loadPhoto("note", 0, "thumb")).resolves.toBe("blob:1");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("releases the old map's photos and fetches again after the map changes", async () => {
    const { loadPhoto, openOtherMap } = await openMap();
    await loadPhoto("note", 0, "thumb");

    openOtherMap();

    await expect(loadPhoto("note", 0, "thumb")).resolves.toBe("blob:2");
    expect(revoked).toEqual(["blob:1"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("fetches and keeps a photo's preview and its full size separately", async () => {
    const { loadPhoto } = await openMap();

    const urls = [await loadPhoto("note", 0, "thumb"), await loadPhoto("note", 0, "full"), await loadPhoto("note", 0, "thumb")];

    expect(urls).toEqual(["blob:1", "blob:2", "blob:1"]);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      expect.stringMatching(/\/notes\/note\/photos\/0\/thumb$/),
      expect.stringMatching(/\/notes\/note\/photos\/0$/),
    ]);
  });

  it("releases the least recently used photo past 30 photos", async () => {
    const { loadPhoto } = await openMap();
    await loadPhoto("note", 0, "thumb");
    for (let index = 1; index < 30; index++) await loadPhoto("other", index, "thumb");
    await loadPhoto("note", 0, "thumb");
    await loadPhoto("other", 30, "thumb");

    expect(revoked).toEqual(["blob:2"]);
    await expect(loadPhoto("note", 0, "thumb")).resolves.toBe("blob:1");
    expect(fetch).toHaveBeenCalledTimes(31);
  });
});
