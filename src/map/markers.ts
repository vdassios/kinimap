import * as L from "leaflet";
import type { ParcelFilters } from "../filters";
import { changedSinceLastVisit, type Note } from "../notes.svelte";
import { colourOf } from "../visitor";

/** Adds a layer of dropped-pin notes and returns a function that redraws it for the given notes and filters. */
export function markerLayer(map: L.Map, onclick: (id: string, latlng: L.LatLng) => void) {
  const markers = L.layerGroup().addTo(map);
  return (notes: Note[], filters: ParcelFilters) => {
    markers.clearLayers();
    for (const note of notes) {
      if (note.lat === null || note.lng === null) continue;
      if ((filters.recent && !changedSinceLastVisit(note)) || (filters.photographed && !note.photos)) continue;
      const marker = L.circleMarker([note.lat, note.lng], {
        pane: "markerPane",
        radius: 7,
        color: "#ffffff",
        weight: 2.5,
        fillColor: colourOf(note.visitor),
        fillOpacity: 1,
        bubblingMouseEvents: false,
      });
      marker
        .on("mouseover", () => marker.setRadius(9))
        .on("mouseout", () => marker.setRadius(7))
        .on("click", () => onclick(note.id, marker.getLatLng()))
        .addTo(markers);
    }
  };
}
