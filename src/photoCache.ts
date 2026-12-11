import { fetchPhoto, notesState } from "./notes.svelte";

const MAX_PHOTOS = 100;

type Entry = { url: Promise<string>; loaded?: string };

const entries = new Map<string, Entry>();
let entriesMapId: string | null = null;

function clear(): void {
  for (const { loaded } of entries.values()) if (loaded) URL.revokeObjectURL(loaded);
  entries.clear();
}

function evictLoaded(): void {
  for (const [key, { loaded }] of entries) {
    if (entries.size <= MAX_PHOTOS) return;
    if (!loaded) continue;
    URL.revokeObjectURL(loaded);
    entries.delete(key);
  }
}

/** Returns an object URL for a note's photo, fetching it once per open map and keeping the 100 most recently used. A failed load is forgotten, so calling again retries. */
export function loadPhoto(noteId: string, index: number): Promise<string> {
  if (notesState.mapId !== entriesMapId) {
    clear();
    entriesMapId = notesState.mapId;
  }
  const key = `${entriesMapId}/${noteId}/${index}`;
  const cached = entries.get(key);
  if (cached) {
    entries.delete(key);
    entries.set(key, cached);
    return cached.url;
  }
  const entry: Entry = {
    url: fetchPhoto(noteId, index).then((blob) => {
      if (entries.get(key) !== entry) throw new Error("You opened another map before the photo loaded.");
      entry.loaded = URL.createObjectURL(blob);
      evictLoaded();
      return entry.loaded;
    }),
  };
  entry.url.catch(() => entries.get(key) === entry && entries.delete(key));
  entries.set(key, entry);
  return entry.url;
}
