import type { GeoJSONSource, Map as MapLibreMap, PointLike } from "maplibre-gl";
import type { ParcelFilters } from "../filters";
import type { LngLat } from "../geo";
import { changedSinceLastVisit, type Note } from "../notes.svelte";
import { colourOf } from "../visitor";

const STROKE = 2.5;

/** Adds a layer of dropped-pin notes; `draw` redraws it for the given notes and filters, and `at` finds the pin at a point on the screen. */
export function markerLayer(map: MapLibreMap) {
  let hoveredId: string | null = null;
  map.addSource("markers", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "id" });
  map.addLayer({
    id: "markers",
    type: "circle",
    source: "markers",
    paint: {
      "circle-radius": ["case", ["boolean", ["feature-state", "hover"], false], 9 - STROKE / 2, 7 - STROKE / 2],
      "circle-color": ["get", "colour"],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": STROKE,
    },
  });

  function hover(id: string | null) {
    if (hoveredId !== null) map.setFeatureState({ source: "markers", id: hoveredId }, { hover: false });
    hoveredId = id;
    if (id !== null) map.setFeatureState({ source: "markers", id }, { hover: true });
  }

  map.on("mousemove", "markers", (event) => {
    map.getCanvas().style.cursor = "pointer";
    const id = String(event.features![0].id);
    if (id !== hoveredId) hover(id);
  });
  map.on("mouseleave", "markers", () => {
    map.getCanvas().style.cursor = "";
    hover(null);
  });

  return {
    draw(notes: Note[], filters: ParcelFilters) {
      const features = notes.flatMap((note) => {
        if (note.lat === null || note.lng === null) return [];
        if ((filters.recent && !changedSinceLastVisit(note)) || (filters.photographed && !note.photos)) return [];
        const geometry = { type: "Point", coordinates: [note.lng, note.lat] };
        return [{ type: "Feature", geometry, properties: { id: note.id, colour: colourOf(note.visitor) } }];
      });
      map.getSource<GeoJSONSource>("markers")!.setData({ type: "FeatureCollection", features });
    },

    at(point: PointLike): { id: string; lat: number; lng: number } | undefined {
      const [feature] = map.queryRenderedFeatures(point, { layers: ["markers"] });
      if (!feature) return undefined;
      const [lng, lat] = (feature.geometry as { coordinates: LngLat }).coordinates;
      return { id: String(feature.id), lat, lng };
    },
  };
}
