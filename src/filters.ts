import type { Parcel } from "./NotePopup.svelte";

export const AREA_RANGES = [
  { label: "< 300 m²", min: 0, max: 300 },
  { label: "300–1,000 m²", min: 300, max: 1000 },
  { label: "≥ 1,000 m²", min: 1000, max: Infinity },
];

export interface ParcelFilters {
  area: number | null;
  noted: boolean;
  singleProperty: boolean;
}

export const NO_FILTERS: ParcelFilters = { area: null, noted: false, singleProperty: false };

/** Returns whether a parcel passes every active filter; notedKaeks holds the KAEKs that have notes. */
export function passes(parcel: Parcel, filters: ParcelFilters, notedKaeks: Set<string | null>): boolean {
  const range = filters.area === null ? null : AREA_RANGES[filters.area];
  return (
    (!range || (parcel.area_m2 >= range.min && parcel.area_m2 < range.max)) &&
    (!filters.noted || notedKaeks.has(parcel.kaek)) &&
    (!filters.singleProperty || (parcel.prop_hor === 0 && parcel.prop_vert === 0))
  );
}
