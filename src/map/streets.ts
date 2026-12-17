import type { Map as MapLibreMap } from "maplibre-gl";
import type { LngLat } from "../geo";

const STREET_CLASSES = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "busway"];

/** Returns the lines of the streets in the map's loaded tiles that Street View can cover: roads and pedestrian streets, without tunnels, service roads, or footways. */
export function streetLines(map: MapLibreMap): LngLat[][] {
  const features = map.querySourceFeatures("openmaptiles", {
    sourceLayer: "transportation",
    filter: [
      "all",
      ["!=", ["get", "brunnel"], "tunnel"],
      ["any", ["in", ["get", "class"], ["literal", STREET_CLASSES]], ["==", ["get", "subclass"], "pedestrian"]],
    ],
  });
  return features.flatMap(({ geometry }) => {
    if (geometry.type === "LineString") return [geometry.coordinates as LngLat[]];
    if (geometry.type === "MultiLineString") return geometry.coordinates as LngLat[][];
    return [];
  });
}
