import { describe, expect, it } from "vitest";
import { filterCandidates } from "../scripts/filter.mjs";

const LON0 = 23.73;
const LAT0 = 37.98;
const M_PER_DEG_LAT = 111320;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((LAT0 * Math.PI) / 180);

function parcel(kaek, descr, area, x, y, w = 15, h = 15) {
  const lon = (m) => LON0 + m / M_PER_DEG_LON;
  const lat = (m) => LAT0 + m / M_PER_DEG_LAT;
  return {
    type: "Feature",
    properties: { KAEK: kaek, DESCR: descr, MAIN_USE: "", AREA: area, PERIMETER: 60, LINK: kaek },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lon(x), lat(y)],
          [lon(x + w), lat(y)],
          [lon(x + w), lat(y + h)],
          [lon(x), lat(y + h)],
          [lon(x), lat(y)],
        ],
      ],
    },
  };
}

const area = parcel("area", null, 0, -500, -500, 1000, 1000);
const kaeks = (parcels) => filterCandidates(parcels, area).candidates.map((c) => c.properties.kaek);

describe("filterCandidates", () => {
  it("drops a commercial parcel touching a residential one across a digitising gap", () => {
    const shop = parcel("shop", "Εμπόριο", 200, 0, 0);
    const home = parcel("home", "Κατοικία < 80%", 200, 15.2, 0);
    expect(kaeks([shop, home])).toEqual([]);
  });

  it("keeps a commercial parcel touching only another commercial one", () => {
    const shop = parcel("shop", "Εμπόριο", 200, 0, 0);
    const office = parcel("office", "Τράπεζα – Γραφείο – Επιχείρηση", 90, 15, 0);
    const [candidate] = filterCandidates([shop, office], area).candidates;
    expect(candidate.properties).toMatchObject({ kaek: "shop", neighbour_count: 1, neighbour_uses: ["Τράπεζα – Γραφείο – Επιχείρηση"] });
  });

  it("counts neighbours that have no use", () => {
    const shop = parcel("shop", "Εμπόριο", 200, 0, 0);
    const blank = parcel("blank", null, 200, 15, 0);
    const [candidate] = filterCandidates([shop, blank], area).candidates;
    expect(candidate.properties).toMatchObject({ neighbour_count: 1, neighbour_uses: [], no_use_neighbour_count: 1 });
  });

  it("drops a commercial parcel under 120 m²", () => {
    expect(kaeks([parcel("small", "Εμπόριο", 119.9, 0, 0)])).toEqual([]);
  });

  it("does not count a parcel across a street as a neighbour", () => {
    const shop = parcel("shop", "Εμπόριο", 200, 0, 0);
    const home = parcel("home", "Κατοικία >= 80%", 200, 25, 0);
    const [candidate] = filterCandidates([shop, home], area).candidates;
    expect(candidate.properties).toMatchObject({ kaek: "shop", neighbour_count: 0 });
  });
});
