import * as L from "leaflet";
import { LOCATION_COLOUR } from "../theme";

export type LocateMode = "off" | "shown" | "following";

const ERRORS: Record<number, string> = {
  0: "This browser can't share your location.",
  1: "Location access is blocked. Allow it in your browser's site settings.",
};

/** Shows the visitor's location and, while following, keeps it in view unless a popup is open; reports each change through onchange. */
export function locator(map: L.Map, popupOpen: () => boolean, onchange: (mode: LocateMode, message: string) => void) {
  const located = L.layerGroup().addTo(map);
  let mode: LocateMode = "off";
  let message = "";
  let here: L.LatLng | undefined;
  let accuracyCircle: L.Circle | undefined;
  let dots: L.CircleMarker[] = [];

  function set(next: LocateMode, nextMessage = message) {
    if (mode === "off" && next !== "off") map.locate({ watch: true, enableHighAccuracy: true });
    if (mode !== "off" && next === "off") {
      map.stopLocate();
      located.clearLayers();
      here = undefined;
      accuracyCircle = undefined;
      dots = [];
    }
    if (next === mode && nextMessage === message) return;
    mode = next;
    message = nextMessage;
    onchange(mode, message);
  }

  function stopFollowing() {
    if (mode === "following") set("shown");
  }

  map.on("locationfound", ({ latlng, accuracy }: L.LocationEvent) => {
    const first = !here;
    here = latlng;
    set(mode, "");
    if (accuracyCircle) {
      accuracyCircle.setLatLng(latlng).setRadius(accuracy);
      for (const marker of dots) marker.setLatLng(latlng);
    } else {
      accuracyCircle = L.circle(latlng, {
        radius: accuracy,
        interactive: false,
        color: LOCATION_COLOUR,
        weight: 1,
        fillOpacity: 0.1,
      }).addTo(located);
      const dot = { pane: "markerPane", interactive: false, fillColor: LOCATION_COLOUR, fillOpacity: 1 };
      dots = [
        L.circleMarker(latlng, { ...dot, radius: 13, stroke: false, fillOpacity: 0.2 }).addTo(located),
        L.circleMarker(latlng, { ...dot, radius: 7, color: "#ffffff", weight: 3 }).addTo(located),
      ];
    }
    if (mode !== "following" || popupOpen()) return;
    if (first) map.setView(latlng, Math.max(map.getZoom(), 18));
    else map.panTo(latlng);
  });
  map.on("locationerror", ({ code }: L.ErrorEvent) => set(code < 2 ? "off" : mode, ERRORS[code] ?? "Waiting for your location…"));
  map.on("dragstart", stopFollowing);

  return {
    stopFollowing,
    cycle() {
      if (mode === "following") return set("off", "");
      set("following", "");
      if (here) map.setView(here, Math.max(map.getZoom(), 18));
    },
  };
}
