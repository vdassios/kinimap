import type { Parcel } from "../shared/parcel";

export const AREA_RANGES = [
  { label: "< 300", min: 0, max: 300 },
  { label: "300–1,000", min: 300, max: 1000 },
  { label: "≥ 1,000", min: 1000, max: Infinity },
];

export const USES = [
  { code: "3220", label: "Office", title: "Τράπεζα – Γραφείο – Επιχείρηση" },
  { code: "3100", label: "Retail", title: "Εμπόριο" },
  { code: "3230", label: "Hotel & dining", title: "Ξενοδοχείο – Εστιατόριο" },
];

export interface ParcelFilters {
  areas: number[];
  uses: string[];
  noted: boolean;
  photographed: boolean;
  singleProperty: boolean;
  recent: boolean;
}

export const NO_FILTERS: ParcelFilters = { areas: [], uses: [], noted: false, photographed: false, singleProperty: false, recent: false };

export interface ParcelActivity {
  noted: Set<string | null>;
  photographed: Set<string | null>;
  recent: Set<string | null>;
}

/** Returns whether another visitor made a change after `since`. */
export function isRecent(change: { updated_at: number | null; visitor: string | null }, since: number, visitor: string): boolean {
  return change.updated_at !== null && change.updated_at > since && change.visitor !== visitor;
}

/** Returns whether a parcel passes every active filter; activity holds the KAEKs with notes, with photos, and with recent changes. */
export function passes(parcel: Parcel, filters: ParcelFilters, activity: ParcelActivity): boolean {
  return (
    (filters.areas.length === 0 ||
      filters.areas.some((index) => parcel.area_m2 >= AREA_RANGES[index].min && parcel.area_m2 < AREA_RANGES[index].max)) &&
    (filters.uses.length === 0 || filters.uses.includes(parcel.use_code)) &&
    (!filters.noted || activity.noted.has(parcel.kaek)) &&
    (!filters.photographed || activity.photographed.has(parcel.kaek)) &&
    (!filters.singleProperty || (parcel.prop_hor === 0 && parcel.prop_vert === 0)) &&
    (!filters.recent || activity.recent.has(parcel.kaek))
  );
}

export interface Thread<T> {
  lat: number;
  lng: number;
  notes: T[];
}

/** Groups the notes dropped on the map into threads, one for each exact spot, in the order the threads started. */
export function threadsOf<T extends { lat: number | null; lng: number | null }>(notes: T[]): Thread<T>[] {
  const threads = new Map<string, Thread<T>>();
  for (const note of notes) {
    if (note.lat === null || note.lng === null) continue;
    const key = `${note.lat},${note.lng}`;
    if (!threads.has(key)) threads.set(key, { lat: note.lat, lng: note.lng, notes: [] });
    threads.get(key)!.notes.push(note);
  }
  return [...threads.values()];
}
