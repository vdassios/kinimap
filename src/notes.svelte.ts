export interface Note {
  id: string;
  kaek: string | null;
  lat: number | null;
  lng: number | null;
  text: string;
  visitor: string;
  updated_at: number;
}

export const mapKey = readKey();

export const notesState = $state({ notes: [] as Note[], error: "" });

function readKey(): string | null {
  const fromLink = new URLSearchParams(location.hash.slice(1)).get("k");
  if (fromLink) localStorage.setItem("mapKey", fromLink);
  return localStorage.getItem("mapKey");
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/notes${path}`, {
    ...init,
    headers: { "X-Map-Key": mapKey ?? "" },
  });
  if (response.status === 401) throw new Error("The key in your link is not valid.");
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return response;
}

async function sync(write?: () => Promise<Response>): Promise<void> {
  try {
    await write?.();
    notesState.notes = await (await call("")).json();
    notesState.error = "";
  } catch (error) {
    notesState.error = error instanceof Error ? error.message : String(error);
  }
}

export const refresh = () => sync();

export const saveNote = (note: Omit<Note, "updated_at">) =>
  sync(() => call(`/${note.id}`, { method: "PUT", body: JSON.stringify(note) }));

export const deleteNote = (id: string) => sync(() => call(`/${id}`, { method: "DELETE" }));
