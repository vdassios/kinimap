import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MAP_ID = "0123456789abcdef0123456789abcdef";

function stubDocument(hidden: boolean) {
  const document = Object.assign(new EventTarget(), { hidden });
  vi.stubGlobal("document", document);
  return document;
}

async function openMap() {
  vi.resetModules();
  vi.stubGlobal("location", { hash: `#${MAP_ID}`, pathname: "/", origin: "https://example.test", reload: vi.fn() });
  vi.stubGlobal("history", { replaceState: vi.fn(), pushState: vi.fn() });
  const notes = await import("../../src/notes.svelte");
  notes.initFromLocation();
  return notes;
}

const emptySync = () => Response.json({ notes: [], verdicts: [], visitors: [] });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("map sync", () => {
  it("shows a failed sync until a later sync succeeds, waiting longer after the failure", async () => {
    stubDocument(false);
    const fetch = vi.fn(async () => (fetch.mock.calls.length === 1 ? new Response(null, { status: 500 }) : emptySync()));
    vi.stubGlobal("fetch", fetch);
    const { notesState, startSync } = await openMap();

    const stop = startSync();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(notesState.syncError).toBe("The server answered 500.");
    expect(fetch).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(notesState.syncError).toBe("");
    stop();
  });

  it("doesn't sync while the tab is hidden, and syncs as soon as it shows again", async () => {
    const document = stubDocument(true);
    const fetch = vi.fn(async () => emptySync());
    vi.stubGlobal("fetch", fetch);
    const { startSync } = await openMap();

    const stop = startSync();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetch).not.toHaveBeenCalled();

    document.hidden = false;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(fetch).toHaveBeenCalledTimes(1);
    stop();
  });

  it("keeps the newest verdict when an older save answers last", async () => {
    const answers: ((response: Response) => void)[] = [];
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => answers.push(resolve)));
    const { notesState, saveVerdict } = await openMap();
    const kaek = "050123456789";

    const older = saveVerdict(kaek, "yes");
    const newer = saveVerdict(kaek, "no");
    answers[1](Response.json({ kaek, verdict: "no", updated_at: 2, visitor: "me", seq: 2 }));
    await newer;
    answers[0](Response.json({ kaek, verdict: "yes", updated_at: 1, visitor: "me", seq: 1 }));
    await older;

    expect(notesState.verdicts[kaek]).toBe("no");
  });

  it("asks each sync only for what changed after the newest note or verdict it has", async () => {
    stubDocument(false);
    const verdict = { kaek: "050123456789", verdict: "yes", updated_at: 1, visitor: "v1", seq: 5 };
    const urls: string[] = [];
    const fetch = async (url: string) => {
      urls.push(url);
      return urls.length === 1 ? Response.json({ notes: [], verdicts: [verdict], visitors: [] }) : emptySync();
    };
    vi.stubGlobal("fetch", fetch);
    const { notesState, startSync } = await openMap();

    const stop = startSync();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(urls).toEqual(["/api/sync?since=0", "/api/sync?since=5", "/api/sync?since=5"]);
    expect(notesState.verdicts[verdict.kaek]).toBe("yes");
    stop();
  });
});
