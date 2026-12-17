export type LngLat = [number, number];

export type Bounds = [west: number, south: number, east: number, north: number];

const MERCATOR_RADIUS_M = 6378137;

const MEAN_EARTH_RADIUS_M = 6371008.8;

/** Returns the bounds of a polygon's rings. */
export function boundsOf(rings: LngLat[][]): Bounds {
  const points = rings.flat();
  const lngs = points.map(([lng]) => lng);
  const lats = points.map(([, lat]) => lat);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

export function centreOf([west, south, east, north]: Bounds): { lat: number; lng: number } {
  return { lat: (south + north) / 2, lng: (west + east) / 2 };
}

/** Projects a point to spherical Web Mercator (EPSG:3857) metres. */
export function webMercator({ lat, lng }: { lat: number; lng: number }): { x: number; y: number } {
  const φ = (lat * Math.PI) / 180;
  return { x: (MERCATOR_RADIUS_M * lng * Math.PI) / 180, y: MERCATOR_RADIUS_M * Math.log(Math.tan(Math.PI / 4 + φ / 2)) };
}

/** Returns a closed ring of 64 points lying the given number of metres from the centre. */
export function circleRing([lng, lat]: LngLat, radiusM: number): LngLat[] {
  const angular = radiusM / MEAN_EARTH_RADIUS_M;
  const φ1 = (lat * Math.PI) / 180;
  const λ1 = (lng * Math.PI) / 180;
  const ring = Array.from({ length: 64 }, (_, index): LngLat => {
    const bearing = (index / 64) * 2 * Math.PI;
    const φ2 = Math.asin(Math.sin(φ1) * Math.cos(angular) + Math.cos(φ1) * Math.sin(angular) * Math.cos(bearing));
    const λ2 = λ1 + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(φ1), Math.cos(angular) - Math.sin(φ1) * Math.sin(φ2));
    return [(λ2 * 180) / Math.PI, (φ2 * 180) / Math.PI];
  });
  return [...ring, ring[0]];
}

export type Viewpoint = { lat: number; lng: number; heading: number };

/** Returns the nearest point on the lines within reach of the target, and the compass heading from it to the target, or null when no line is that close. */
export function viewpointFacing(target: { lat: number; lng: number }, lines: LngLat[][], reachM: number): Viewpoint | null {
  const metresPerDegree = (MEAN_EARTH_RADIUS_M * Math.PI) / 180;
  const lngScale = metresPerDegree * Math.cos((target.lat * Math.PI) / 180);
  const toMetres = ([lng, lat]: LngLat) => [(lng - target.lng) * lngScale, (lat - target.lat) * metresPerDegree];
  let best: { x: number; y: number; distance: number } | null = null;
  for (const line of lines) {
    const points = line.map(toMetres);
    for (let index = 1; index < points.length; index++) {
      const [ax, ay] = points[index - 1];
      const [bx, by] = points[index];
      const lengthSquared = (bx - ax) ** 2 + (by - ay) ** 2;
      const along = lengthSquared && Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / lengthSquared));
      const x = ax + along * (bx - ax);
      const y = ay + along * (by - ay);
      const distance = Math.hypot(x, y);
      if (distance <= reachM && (!best || distance < best.distance)) best = { x, y, distance };
    }
  }
  if (!best) return null;
  const heading = ((Math.atan2(-best.x, -best.y) * 180) / Math.PI + 360) % 360;
  return { lat: target.lat + best.y / metresPerDegree, lng: target.lng + best.x / lngScale, heading };
}
