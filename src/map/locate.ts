import type { FilterSpecification, GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { circleRing, type LngLat } from "../geo";
import { LOCATION_COLOUR } from "../theme";

export type LocateMode = "off" | "shown" | "following";

const NO_GEOLOCATION = 0;

const ERRORS: Record<number, string> = {
  [NO_GEOLOCATION]: "This browser can't share your location.",
  1: "Location access is blocked. Allow it in your browser's site settings.",
};

const FOLLOW_ZOOM = 17;

/** Shows the visitor's location and, while following, keeps it in view unless a popup is open; reports each change through onchange. */
export function locator(map: MapLibreMap, popupOpen: () => boolean, onchange: (mode: LocateMode, message: string) => void) {
  let mode: LocateMode = "off";
  let message = "";
  let here: LngLat | undefined;
  let watch: number | undefined;

  map.addSource("location", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  const source = map.getSource<GeoJSONSource>("location")!;
  const isAccuracy: FilterSpecification = ["==", ["geometry-type"], "Polygon"];
  const isDot: FilterSpecification = ["==", ["geometry-type"], "Point"];
  map.addLayer({
    id: "location-accuracy",
    type: "fill",
    source: "location",
    filter: isAccuracy,
    paint: { "fill-color": LOCATION_COLOUR, "fill-opacity": 0.1 },
  });
  map.addLayer({
    id: "location-accuracy-outline",
    type: "line",
    source: "location",
    filter: isAccuracy,
    paint: { "line-color": LOCATION_COLOUR, "line-width": 1 },
  });
  map.addLayer({
    id: "location-halo",
    type: "circle",
    source: "location",
    filter: isDot,
    paint: { "circle-radius": 13, "circle-color": LOCATION_COLOUR, "circle-opacity": 0.2 },
  });
  map.addLayer({
    id: "location-dot",
    type: "circle",
    source: "location",
    filter: isDot,
    paint: { "circle-radius": 7 - 3 / 2, "circle-color": LOCATION_COLOUR, "circle-stroke-color": "#ffffff", "circle-stroke-width": 3 },
  });

  function stopWatching() {
    if (watch !== undefined) navigator.geolocation.clearWatch(watch);
    watch = undefined;
  }

  function centre(position: LngLat) {
    map.easeTo({ center: position, zoom: Math.max(map.getZoom(), FOLLOW_ZOOM) });
  }

  function found({ coords }: GeolocationPosition) {
    const first = !here;
    here = [coords.longitude, coords.latitude];
    set(mode, "");
    source.setData({
      type: "FeatureCollection",
      features: [
        { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [circleRing(here, coords.accuracy)] } },
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: here } },
      ],
    });
    if (mode !== "following" || popupOpen()) return;
    if (first) centre(here);
    else map.panTo(here);
  }

  function failed(code: number) {
    set(code < 2 ? "off" : mode, ERRORS[code] ?? "Waiting for your location…");
  }

  function set(next: LocateMode, nextMessage = message) {
    if (mode === "off" && next !== "off") {
      if (navigator.geolocation) {
        watch = navigator.geolocation.watchPosition(found, ({ code }) => failed(code), { enableHighAccuracy: true, timeout: 10000 });
      } else {
        queueMicrotask(() => failed(NO_GEOLOCATION));
      }
    }
    if (mode !== "off" && next === "off") {
      stopWatching();
      source.setData({ type: "FeatureCollection", features: [] });
      here = undefined;
    }
    if (next === mode && nextMessage === message) return;
    mode = next;
    message = nextMessage;
    onchange(mode, message);
  }

  function stopFollowing() {
    if (mode === "following") set("shown");
  }

  map.on("dragstart", stopFollowing);
  map.on("remove", stopWatching);

  return {
    stopFollowing,
    cycle() {
      if (mode === "following") return set("off", "");
      set("following", "");
      if (here) centre(here);
    },
  };
}
