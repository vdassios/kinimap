import type { Parcel } from "./NotePopup.svelte";

export const AREA_RANGES = [
  { label: "< 300 m²", min: 0, max: 300 },
  { label: "300–1,000 m²", min: 300, max: 1000 },
  { label: "≥ 1,000 m²", min: 1000, max: Infinity },
];

export interface ParcelFilters {
  area: number | null;
  noted: boolean;
  photographed: boolean;
  singleProperty: boolean;
  recent: boolean;
}

export const NO_FILTERS: ParcelFilters = { area: null, noted: false, photographed: false, singleProperty: false, recent: false };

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
  const range = filters.area === null ? null : AREA_RANGES[filters.area];
  return (
    (!range || (parcel.area_m2 >= range.min && parcel.area_m2 < range.max)) &&
    (!filters.noted || activity.noted.has(parcel.kaek)) &&
    (!filters.photographed || activity.photographed.has(parcel.kaek)) &&
    (!filters.singleProperty || (parcel.prop_hor === 0 && parcel.prop_vert === 0)) &&
    (!filters.recent || activity.recent.has(parcel.kaek))
  );
}
