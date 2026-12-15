import { describe, expect, it } from "vitest";
import { isRecent, NO_FILTERS, passes, threadsOf } from "../src/filters";
import type { Parcel } from "../shared/parcel";

function parcel(kaek: string, area_m2: number, prop_hor = 0, prop_vert = 0): Parcel {
  return {
    kaek,
    use: "Εμπόριο",
    use_code: "3100",
    percentage: 100,
    area_m2,
    perimeter_m: 60,
    prop_vert,
    prop_hor,
    neighbour_count: 1,
    neighbour_uses: [],
    no_use_neighbour_count: 0,
  };
}

const kept = (
  parcels: Parcel[],
  filters = NO_FILTERS,
  noted: (string | null)[] = [],
  recent: (string | null)[] = [],
  photographed: (string | null)[] = [],
) =>
  parcels
    .filter((each) => passes(each, filters, { noted: new Set(noted), photographed: new Set(photographed), recent: new Set(recent) }))
    .map((each) => each.kaek);

describe("passes", () => {
  it("puts a parcel on a range boundary in the range that starts there", () => {
    const parcels = [parcel("a", 299.9), parcel("b", 300), parcel("c", 1000)];
    expect(kept(parcels, { ...NO_FILTERS, areas: [0] })).toEqual(["a"]);
    expect(kept(parcels, { ...NO_FILTERS, areas: [1] })).toEqual(["b"]);
    expect(kept(parcels, { ...NO_FILTERS, areas: [2] })).toEqual(["c"]);
  });

  it("keeps parcels in any of the chosen ranges", () => {
    const parcels = [parcel("a", 150), parcel("b", 500), parcel("c", 2000)];
    expect(kept(parcels, { ...NO_FILTERS, areas: [0, 2] })).toEqual(["a", "c"]);
  });

  it("keeps parcels with any of the chosen uses", () => {
    const parcels = [parcel("a", 400), { ...parcel("b", 400), use_code: "3220" }, { ...parcel("c", 400), use_code: "3230" }];
    expect(kept(parcels, { ...NO_FILTERS, uses: ["3100", "3230"] })).toEqual(["a", "c"]);
  });

  it("keeps only parcels that match every active filter", () => {
    const parcels = [
      parcel("a", 400),
      parcel("b", 400, 3),
      parcel("c", 400, 0, 2),
      parcel("d", 150),
      { ...parcel("e", 400), use_code: "3230" },
    ];
    const filters = { areas: [1], uses: ["3100"], noted: true, photographed: true, singleProperty: true, recent: true };
    const all = ["a", "b", "c", "d", "e"];
    expect(kept(parcels, filters, all, all, all)).toEqual(["a"]);
    expect(kept(parcels, filters, ["b"], all, all)).toEqual([]);
    expect(kept(parcels, filters, all, ["b"], all)).toEqual([]);
    expect(kept(parcels, filters, all, all, ["b"])).toEqual([]);
  });
});

describe("isRecent", () => {
  it("counts only changes by other visitors after the last visit", () => {
    expect(isRecent({ updated_at: 2000, visitor: "other" }, 1000, "me")).toBe(true);
    expect(isRecent({ updated_at: 2000, visitor: "me" }, 1000, "me")).toBe(false);
    expect(isRecent({ updated_at: 1000, visitor: "other" }, 1000, "me")).toBe(false);
    expect(isRecent({ updated_at: null, visitor: null }, 1000, "me")).toBe(false);
  });
});

describe("threadsOf", () => {
  it("stacks the notes dropped on one spot into one thread and leaves out parcel notes", () => {
    const notes = [
      { id: "a", kaek: null, lat: 37.98, lng: 23.72 },
      { id: "b", kaek: "050681726008", lat: null, lng: null },
      { id: "c", kaek: null, lat: 37.99, lng: 23.73 },
      { id: "d", kaek: null, lat: 37.98, lng: 23.72 },
    ];
    expect(threadsOf(notes).map((thread) => thread.notes.map((note) => note.id))).toEqual([["a", "d"], ["c"]]);
  });
});
