import type { Note, NoteInput } from "./note";

export type { Note };

export const mapKey = readKey();

export const notesState = $state({ notes: [] as Note[], error: "" });

const known = new Map<string, Note>();
let cursor = 0;

class Conflict extends Error {
  constructor(readonly current: Note) {
    super("Someone else changed this note first.");
  }
}

function readKey(): string | null {
  const fromLink = new URLSearchParams(location.hash.slice(1)).get("k");
  if (fromLink) localStorage.setItem("mapKey", fromLink);
  return localStorage.getItem("mapKey");
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/notes${path}`, {
    ...init,
    headers: { "X-Map-Key": mapKey ?? "" },
  });
  if (response.status === 401) throw new Error("The key in your link is not valid.");
  if (response.status === 409) throw new Conflict(await response.json());
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return response.json();
}

/** Keeps the newest version of each changed note and republishes the live notes in edit order. */
function apply(changes: Note[]): void {
  const newer = changes.filter((note) => note.seq > (known.get(note.id)?.seq ?? 0));
  if (!newer.length) return;
  for (const note of newer) known.set(note.id, note);
  notesState.notes = [...known.values()].filter((note) => note.deleted_at === null).sort((a, b) => a.seq - b.seq);
}

interface Outcome {
  ok: boolean;
  current?: Note;
}

/** Runs a request and shows its error; on a version conflict, applies and returns the server's current note. */
async function attempt(action: () => Promise<void>): Promise<Outcome> {
  try {
    await action();
    notesState.error = "";
    return { ok: true };
  } catch (error) {
    if (error instanceof Conflict) {
      apply([error.current]);
      return { ok: false, current: error.current };
    }
    notesState.error = error instanceof Error ? error.message : String(error);
    return { ok: false };
  }
}

export const refresh = () =>
  attempt(async () => {
    const changes = await call<Note[]>(`?since=${cursor}`);
    apply(changes);
    cursor = changes.at(-1)?.seq ?? cursor;
  });

export const saveNote = (note: NoteInput) =>
  attempt(async () => apply([await call<Note>(`/${note.id}`, { method: "PUT", body: JSON.stringify(note) })]));

export const deleteNote = (note: Note) =>
  attempt(async () => apply([await call<Note>(`/${note.id}?seq=${note.seq}`, { method: "DELETE" })]));
