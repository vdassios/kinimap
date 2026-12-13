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
