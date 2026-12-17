import { expect, it } from "vitest";
import { circleRing, viewpointFacing, webMercator, type LngLat } from "../src/geo";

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

it("stands on the nearest street within reach and faces the target", () => {
  const target = { lat: 37.9838, lng: 23.7275 };
  const metre = 1 / 111195;
  const southStreet: LngLat[] = [
    [23.7265, target.lat - 20 * metre],
    [23.7285, target.lat - 20 * metre],
  ];
  const eastStreet: LngLat[] = [
    [target.lng + 40 * metre, 37.9828],
    [target.lng + 40 * metre, 37.9848],
  ];
  const view = viewpointFacing(target, [eastStreet, southStreet], 100)!;
  expect(haversineM([view.lng, view.lat], [target.lng, target.lat - 20 * metre])).toBeLessThan(0.1);
  expect(view.heading).toBeCloseTo(0, 3);
  expect(viewpointFacing(target, [eastStreet], 100)!.heading).toBeCloseTo(270, 1);
});

it("finds no viewpoint when every street is out of reach", () => {
  const target = { lat: 37.9838, lng: 23.7275 };
  const farStreet: LngLat[] = [
    [23.7265, 37.9858],
    [23.7285, 37.9858],
  ];
  expect(viewpointFacing(target, [farStreet], 100)).toBeNull();
});
