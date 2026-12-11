import { describe, expect, it } from "vitest";
import { NO_FILTERS, passes } from "../src/filters";
import type { Parcel } from "../src/NotePopup.svelte";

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

const kept = (parcels: Parcel[], filters = NO_FILTERS, noted = new Set<string | null>()) =>
  parcels.filter((each) => passes(each, filters, noted)).map((each) => each.kaek);

describe("passes", () => {
  it("puts a parcel on a range boundary in the range that starts there", () => {
    const parcels = [parcel("a", 299.9), parcel("b", 300), parcel("c", 1000)];
    expect(kept(parcels, { ...NO_FILTERS, area: 0 })).toEqual(["a"]);
    expect(kept(parcels, { ...NO_FILTERS, area: 1 })).toEqual(["b"]);
    expect(kept(parcels, { ...NO_FILTERS, area: 2 })).toEqual(["c"]);
  });

  it("keeps only parcels that match every active filter", () => {
    const parcels = [parcel("a", 400), parcel("b", 400, 3), parcel("c", 400, 0, 2), parcel("d", 150)];
    const filters = { area: 1, noted: true, singleProperty: true };
    expect(kept(parcels, filters, new Set(["a", "b", "c", "d"]))).toEqual(["a"]);
    expect(kept(parcels, filters, new Set(["b"]))).toEqual([]);
  });
});
