import { readFileSync } from "node:fs";
import bbox from "@turf/bbox";
import { expect, it } from "vitest";
import { SEARCH_AREA_BOUNDS } from "../shared/parcel";

it("frames the map on the bounding box of the search area file", () => {
  const area = JSON.parse(readFileSync("public/search-area.geojson", "utf8"));
  const [west, south, east, north] = bbox(area);
  expect(SEARCH_AREA_BOUNDS).toEqual([
    [south, west],
    [north, east],
  ]);
});
