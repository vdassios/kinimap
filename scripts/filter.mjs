import bbox from "@turf/bbox";
import booleanIntersects from "@turf/boolean-intersects";
import buffer from "@turf/buffer";

export const COMMERCIAL_CODES = new Set(["3100", "3220", "3230"]);
export const MIN_AREA_M2 = 120;
const RESIDENTIAL = "Κατοικία";
const TOUCH_BUFFER_M = 0.5;

const round1 = (n) => Math.round(n * 10) / 10;
const boxesOverlap = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/** Returns in-area commercial parcels of at least 120 m² with no residential neighbour,
 * as contract-shaped features, plus how many in-area commercial parcels were considered. */
export function filterCandidates(parcels, area) {
  const boxes = parcels.map((p) => bbox(p));
  const commercial = parcels.filter(
    (p) => COMMERCIAL_CODES.has(p.properties.MAIN_USE) && p.properties.AREA >= MIN_AREA_M2 && booleanIntersects(p, area),
  );
  const candidates = [];
  for (const parcel of commercial) {
    const grown = buffer(parcel, TOUCH_BUFFER_M, { units: "meters" });
    const grownBox = bbox(grown);
    const neighbours = parcels.filter(
      (other, i) => other !== parcel && boxesOverlap(grownBox, boxes[i]) && booleanIntersects(grown, other),
    );
    if (neighbours.some((n) => n.properties.DESCR?.includes(RESIDENTIAL))) continue;
    const p = parcel.properties;
    candidates.push({
      type: "Feature",
      geometry: parcel.geometry,
      properties: {
        kaek: p.KAEK,
        use: p.DESCR,
        use_code: p.MAIN_USE,
        percentage: p.PERCENTAGE,
        area_m2: round1(p.AREA),
        perimeter_m: round1(p.PERIMETER),
        prop_vert: p.PROP_VERT,
        prop_hor: p.PROP_HOR,
        neighbour_count: neighbours.length,
        neighbour_uses: [...new Set(neighbours.map((n) => n.properties.DESCR).filter(Boolean))],
        no_use_neighbour_count: neighbours.filter((n) => !n.properties.DESCR).length,
        link: p.LINK,
      },
    });
  }
  return { commercialCount: commercial.length, candidates };
}
