import { describe, expect, it } from "vitest";
import { filterCandidates } from "../scripts/filter.mjs";

const LON0 = 23.73;
const LAT0 = 37.98;
const M_PER_DEG_LAT = 111320;
const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((LAT0 * Math.PI) / 180);

const SHOP = ["3100", "Εμπόριο"];
const OFFICE = ["3220", "Τράπεζα – Γραφείο – Επιχείρηση"];
const HOTEL = ["3230", "Ξενοδοχείο – Εστιατόριο"];
const SCHOOL = ["3260", "Εκπαίδευση – Επιστήμη"];
const NO_USE = [null, null];

function parcel(kaek, [code, descr], area, x, y, w = 15, h = 15) {
  const lon = (m) => LON0 + m / M_PER_DEG_LON;
  const lat = (m) => LAT0 + m / M_PER_DEG_LAT;
  return {
    type: "Feature",
    properties: { KAEK: kaek, DESCR: descr, MAIN_USE: code, AREA: area, PERIMETER: 60, LINK: kaek },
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

const area = parcel("area", NO_USE, 0, -500, -500, 1000, 1000);
const kaeks = (parcels) => filterCandidates(parcels, area).candidates.map((c) => c.properties.kaek);

describe("filterCandidates", () => {
  it("drops a commercial parcel touching a residential one across a digitising gap", () => {
    const shop = parcel("shop", SHOP, 200, 0, 0);
    const home = parcel("home", ["4001", "Κατοικία < 80%"], 200, 15.2, 0);
    expect(kaeks([shop, home])).toEqual([]);
  });

  it("keeps a commercial parcel touching only another commercial one", () => {
    const shop = parcel("shop", SHOP, 200, 0, 0);
    const office = parcel("office", OFFICE, 90, 15, 0);
    const [candidate] = filterCandidates([shop, office], area).candidates;
    expect(candidate.properties).toMatchObject({ kaek: "shop", neighbour_count: 1, neighbour_uses: ["Τράπεζα – Γραφείο – Επιχείρηση"] });
  });

  it("counts neighbours that have no use", () => {
    const shop = parcel("shop", SHOP, 200, 0, 0);
    const blank = parcel("blank", NO_USE, 200, 15, 0);
    const [candidate] = filterCandidates([shop, blank], area).candidates;
    expect(candidate.properties).toMatchObject({ neighbour_count: 1, neighbour_uses: [], no_use_neighbour_count: 1 });
  });

  it("keeps shops, offices, and hotels but not other services", () => {
    const parcels = [
      parcel("shop", SHOP, 200, 0, 0),
      parcel("office", OFFICE, 200, 100, 0),
      parcel("hotel", HOTEL, 200, 200, 0),
      parcel("school", SCHOOL, 200, 300, 0),
    ];
    expect(kaeks(parcels)).toEqual(["shop", "office", "hotel"]);
  });

  it("drops a commercial parcel under 120 m²", () => {
    expect(kaeks([parcel("small", SHOP, 119.9, 0, 0)])).toEqual([]);
  });

  it("does not count a parcel across a street as a neighbour", () => {
    const shop = parcel("shop", SHOP, 200, 0, 0);
    const home = parcel("home", ["4000", "Κατοικία >= 80%"], 200, 25, 0);
    const [candidate] = filterCandidates([shop, home], area).candidates;
    expect(candidate.properties).toMatchObject({ kaek: "shop", neighbour_count: 0 });
  });
});
