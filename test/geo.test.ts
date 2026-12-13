import { expect, it } from "vitest";
import { circleRing, webMercator, type LngLat } from "../src/geo";

function haversineM([lng1, lat1]: LngLat, [lng2, lat2]: LngLat) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const a =
    Math.sin(radians(lat2 - lat1) / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(radians(lng2 - lng1) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(a));
}

it("projects to the same Web Mercator metres as Leaflet", () => {
  const { x, y } = webMercator({ lat: 37.9838, lng: 23.7275 });
  expect(x).toBeCloseTo(2641333.22, 2);
  expect(y).toBeCloseTo(4577137.55, 2);
});

it("draws the accuracy circle as a closed ring at the given radius in metres", () => {
  const centre: LngLat = [23.7275, 37.9838];
  const ring = circleRing(centre, 120);
  expect(ring.at(-1)).toEqual(ring[0]);
  for (const point of ring) expect(haversineM(centre, point)).toBeCloseTo(120, 3);
});
