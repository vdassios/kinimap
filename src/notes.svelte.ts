import { isRecent, type ParcelActivity } from "./filters";
import {
  API_VERSION,
  NOT_AUTHOR,
  PHOTOS_PER_MAP,
  type CreatedMap,
  type Note,
  type NoteInput,
  type ParcelVerdict,
  type SyncResponse,
  type Verdict,
  type Visitor,
} from "../shared/protocol";
import type { PreparedPhoto } from "./photo";
import { storageGet, storageSet } from "./storage";
import { savedVisitorName, visitorId, visitorKey } from "./visitor";

export type { Note, Verdict };

const DELETION = "/delete/";

export function deletionLink(mapId: string, token: string): string {
  return `${location.origin}${location.pathname}#${mapId}${DELETION}${token}`;
}

export const notesState = $state({
  mapId: null as string | null,
  missing: false,
  createdDeletionToken: "",
  pendingDeleteToken: "",
  notes: [] as Note[],
  verdicts: {} as Record<string, Verdict | null>,
  recentVerdicts: {} as Record<string, boolean>,
  names: {} as Record<string, string>,
  syncError: "",
  unsaved: false,
  outdated: false,
});

export const OUTDATED = "The map was updated. Copy your text, then reload the page.";

const lastVisitKey = (mapId: string | null) => `lastVisit:${mapId}`;
let lastVisit = Date.now();

/** Returns whether another visitor changed a note or verdict since this browser last had the map open. */
export const changedSinceLastVisit = (change: Parameters<typeof isRecent>[0]) => isRecent(change, lastVisit, visitorId);

const known = new Map<string, Note>();
const verdictSeqs = new Map<string, number>();
let cursor = 0;
let synced = false;

function initMap(mapId: string | null): void {
  known.clear();
  verdictSeqs.clear();
  cursor = 0;
  synced = false;
  lastVisit = Number(storageGet(lastVisitKey(mapId))) || Date.now();
  Object.assign(notesState, {
    mapId,
    missing: false,
    createdDeletionToken: "",
    pendingDeleteToken: "",
    notes: [],
    verdicts: {},
    recentVerdicts: {},
    names: {},
    syncError: "",
  });
}

/** Opens the map named in the address and takes any deletion token out of it; with unsaved text or an unseen deletion link, puts the current map back in the address instead. */
export function initFromLocation(): void {
  const [linkedId, token = ""] = location.hash.slice(1).split(DELETION);
  const mapId = linkedId || null;
  if (mapId !== notesState.mapId) {
    if (notesState.unsaved || notesState.createdDeletionToken) {
      history.replaceState(null, "", notesState.mapId ? `#${notesState.mapId}` : location.pathname);
      return;
    }
    initMap(mapId);
  }
  if (!token) return;
  history.replaceState(null, "", `#${mapId}`);
  notesState.pendingDeleteToken = token;
}

class Conflict extends Error {
  constructor(readonly current: Note) {
    super("Someone else changed this note first.");
  }
}

/** Sends an API request; after a 426 it reloads the page, or, with unsaved text, stops sending requests. A 410 marks the map missing. */
async function send(path: string, init?: RequestInit): Promise<Response> {
  if (notesState.outdated) throw new Error(OUTDATED);
  const mapId = notesState.mapId;
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: {
      "X-Map-Id": mapId ?? "",
      "X-Api-Version": String(API_VERSION),
      "X-Visitor-Id": visitorId,
      "X-Visitor-Key": visitorKey,
    },
  });
  if (notesState.mapId !== mapId) throw new Error("You opened another map before the server answered.");
  if (response.status === 426) {
    notesState.outdated = true;
    if (!notesState.unsaved) location.reload();
    throw new Error(OUTDATED);
  }
  if (response.status === 410) {
    notesState.missing = true;
    throw new Error("No map at this link.");
  }
  if (response.status === 401)
    throw new Error("Another browser already uses your visitor id on this map, so it refuses changes from this one.");
  if (response.status === 403) {
    throw new Error(
      (await response.text()) === NOT_AUTHOR ? "Only the note's author can change it." : "That token doesn't match this map.",
    );
  }
  if (response.status === 422) throw new Error("Someone on this map already uses that name. Pick another.");
  if (response.status === 409) throw new Conflict(await response.json());
  if (response.status === 507) throw new Error(`This map holds its limit of ${PHOTOS_PER_MAP} photos. Delete some to add more.`);
  if (response.status === 503) throw new Error("The site has reached its photo limit for now. Try again tomorrow.");
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return response;
}

const call = async <T>(path: string, init?: RequestInit): Promise<T> => (await send(path, init)).json();

/** Keeps the newest version of each changed note and republishes the live notes in edit order. */
function apply(changes: Note[]): void {
  const newer = changes.filter((note) => note.seq > (known.get(note.id)?.seq ?? 0));
  if (!newer.length) return;
  for (const note of newer) known.set(note.id, note);
  notesState.notes = [...known.values()].filter((note) => note.deleted_at === null).sort((a, b) => a.seq - b.seq);
}

export type Outcome = { ok: true } | { ok: false; error: string; current?: Note };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Runs a request and returns its error; on a version conflict, applies and returns the server's current note. */
async function attempt(action: () => Promise<void>): Promise<Outcome> {
  try {
    await action();
    return { ok: true };
  } catch (error) {
    if (error instanceof Conflict) {
      apply([error.current]);
      return { ok: false, error: error.message, current: error.current };
    }
    return { ok: false, error: messageOf(error) };
  }
}

/** Keeps the newest version of each changed verdict, so an answer that arrives late never undoes a later save. */
function applyVerdicts(rows: ParcelVerdict[]): void {
  for (const row of rows) {
    if (row.seq <= (verdictSeqs.get(row.kaek) ?? 0)) continue;
    verdictSeqs.set(row.kaek, row.seq);
    notesState.verdicts[row.kaek] = row.verdict;
    notesState.recentVerdicts[row.kaek] = changedSinceLastVisit(row);
  }
}

/** Returns a parcel's saved verdict; one never set is MAYBE when a neighbour has no recorded use. */
export function verdictOf(parcel: { kaek: string; no_use_neighbour_count: number }): Verdict | null {
  if (parcel.kaek in notesState.verdicts) return notesState.verdicts[parcel.kaek];
  return parcel.no_use_neighbour_count > 0 ? "maybe" : null;
}

const activity = $derived.by((): ParcelActivity => {
  const recent = new Set(notesState.notes.filter(changedSinceLastVisit).map((note) => note.kaek));
  for (const [kaek, changed] of Object.entries(notesState.recentVerdicts)) if (changed) recent.add(kaek);
  return {
    noted: new Set(notesState.notes.map((note) => note.kaek)),
    photographed: new Set(notesState.notes.filter((note) => note.photos > 0).map((note) => note.kaek)),
    recent,
  };
});

/** Returns the KAEKs with notes, with photos, and with recent changes, recomputed only when the notes or verdicts change. */
export const parcelActivity = () => activity;

function applyNames(rows: Visitor[]): void {
  for (const { id, name } of rows) notesState.names[id] = name;
}

const SYNC_INTERVAL = 10_000;
const SYNC_MAX_INTERVAL = 60_000;

/** Fetches what changed on the map and returns whether it worked; a failure shows in `syncError` until a sync succeeds. */
async function sync(): Promise<boolean> {
  const mapId = notesState.mapId;
  try {
    const { notes, verdicts, visitors } = await call<SyncResponse>(`/sync?since=${cursor}`);
    const first = !synced;
    apply(notes);
    applyVerdicts(verdicts);
    cursor = Math.max(cursor, notes.at(-1)?.seq ?? 0, verdicts.at(-1)?.seq ?? 0);
    applyNames(visitors);
    storageSet(lastVisitKey(mapId), String(Date.now()));
    notesState.syncError = "";
    synced = true;
    const name = savedVisitorName();
    if (first && name && notesState.names[visitorId] !== name) void saveName(name);
    return true;
  } catch (error) {
    if (notesState.mapId === mapId) notesState.syncError = messageOf(error);
    return false;
  }
}

/** Syncs now and then every 10 seconds, pausing while the tab is hidden and backing off after failures; returns a function that stops it. */
export function startSync(): () => void {
  let stopped = false;
  let running = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = () => stopped || notesState.outdated || notesState.missing || !notesState.mapId;

  async function run() {
    clearTimeout(timer);
    if (running || done() || document.hidden) return;
    running = true;
    failures = (await sync()) ? 0 : failures + 1;
    running = false;
    if (!done() && !document.hidden) timer = setTimeout(run, Math.min(SYNC_INTERVAL * 2 ** failures, SYNC_MAX_INTERVAL));
  }

  document.addEventListener("visibilitychange", run);
  void run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", run);
  };
}

function noteBody(note: NoteInput, photos: PreparedPhoto[]): BodyInit {
  if (!photos.length) return JSON.stringify(note);
  const form = new FormData();
  form.set("note", JSON.stringify(note));
  for (const { photo, thumb } of photos) {
    form.append("photo", photo, "photo.jpg");
    form.append("thumb", thumb, "thumb.jpg");
  }
  return form;
}

export const saveNote = (note: NoteInput, photos: PreparedPhoto[] = []) =>
  attempt(async () => apply([await call<Note>(`/notes/${note.id}`, { method: "PUT", body: noteBody(note, photos) })]));

export type PhotoSize = "thumb" | "full";

export const photoUrl = (noteId: string, index: number, size: PhotoSize) =>
  `/api/maps/${notesState.mapId}/notes/${noteId}/photos/${index}${size === "thumb" ? "/thumb" : ""}`;

export const deleteNote = (note: Note) =>
  attempt(async () => apply([await call<Note>(`/notes/${note.id}?seq=${note.seq}`, { method: "DELETE" })]));

export const saveVerdict = (kaek: string, verdict: Verdict | null) =>
  attempt(async () => {
    applyVerdicts([await call<ParcelVerdict>(`/verdicts/${kaek}`, { method: "PUT", body: JSON.stringify({ verdict }) })]);
  });

export const saveName = (name: string) =>
  attempt(async () => {
    applyNames([await call<Visitor>("/visitor", { method: "PUT", body: JSON.stringify({ name }) })]);
  });

export const createMap = () =>
  attempt(async () => {
    const { id, token } = await call<CreatedMap>("/maps", { method: "POST" });
    history.pushState(null, "", `#${id}`);
    initMap(id);
    notesState.createdDeletionToken = token;
  });

export const deleteMap = (token: string) =>
  attempt(async () => {
    await call("/map", { method: "DELETE", body: JSON.stringify({ token }) });
    location.replace(location.pathname);
  });
