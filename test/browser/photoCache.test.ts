import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MAP_ID = "0123456789abcdef0123456789abcdef";
const OTHER_MAP_ID = "fedcba9876543210fedcba9876543210";

let fetch: ReturnType<typeof vi.fn<() => Promise<Response>>>;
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
  fetch = vi.fn(async () => new Response(new Blob(["jpeg"])));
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

    const urls = await Promise.all([loadPhoto("note", 0), loadPhoto("note", 0)]);

    expect(urls).toEqual(["blob:1", "blob:1"]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("fetches a photo again after a failed load", async () => {
    fetch.mockResolvedValueOnce(new Response(null, { status: 500 }));
    const { loadPhoto } = await openMap();

    await expect(loadPhoto("note", 0)).rejects.toThrow("The server answered 500.");
    await expect(loadPhoto("note", 0)).resolves.toBe("blob:1");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("releases the old map's photos and fetches again after the map changes", async () => {
    const { loadPhoto, openOtherMap } = await openMap();
    await loadPhoto("note", 0);

    openOtherMap();

    await expect(loadPhoto("note", 0)).resolves.toBe("blob:2");
    expect(revoked).toEqual(["blob:1"]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("releases the least recently used photo past 100 photos", async () => {
    const { loadPhoto } = await openMap();
    await loadPhoto("note", 0);
    for (let index = 1; index < 100; index++) await loadPhoto("other", index);
    await loadPhoto("note", 0);
    await loadPhoto("other", 100);

    expect(revoked).toEqual(["blob:2"]);
    await expect(loadPhoto("note", 0)).resolves.toBe("blob:1");
    expect(fetch).toHaveBeenCalledTimes(101);
  });
});
