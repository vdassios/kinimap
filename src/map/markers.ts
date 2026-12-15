import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap, PointLike } from "maplibre-gl";
import { threadsOf, type ParcelFilters, type Thread } from "../filters";
import { changedSinceLastVisit, type Note } from "../notes.svelte";
import { colourOf } from "../visitor";

const STROKE = 2.5;
const STACKED: ExpressionSpecification = [">", ["get", "count"], 1];

/** Adds a layer with a pin for each thread of dropped notes; `draw` redraws it for the given notes and filters, and `at` finds the thread of the pin at a point on the screen. */
export function markerLayer(map: MapLibreMap) {
  let hoveredId: string | null = null;
  let drawn = new Map<string, Thread<Note>>();
  map.addSource("markers", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "id" });
  map.addLayer({
    id: "markers",
    type: "circle",
    source: "markers",
    paint: {
      "circle-radius": [
        "+",
        ["case", STACKED, 10 - STROKE / 2, 7 - STROKE / 2],
        ["case", ["boolean", ["feature-state", "hover"], false], 2, 0],
      ],
      "circle-color": ["get", "colour"],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": STROKE,
    },
  });
  map.addLayer({
    id: "marker-counts",
    type: "symbol",
    source: "markers",
    filter: STACKED,
    layout: {
      "text-field": ["to-string", ["get", "count"]],
      "text-font": ["Noto Sans Bold"],
      "text-size": 11,
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": "#ffffff" },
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
      const shown = threadsOf(notes).filter(
        (thread) =>
          (!filters.recent || thread.notes.some(changedSinceLastVisit)) &&
          (!filters.photographed || thread.notes.some((note) => note.photos > 0)),
      );
      drawn = new Map(shown.map((thread) => [thread.notes[0].id, thread]));
      const features = shown.map(({ lat, lng, notes: [first, ...replies] }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: { id: first.id, colour: colourOf(first.visitor), count: 1 + replies.length },
      }));
      map.getSource<GeoJSONSource>("markers")!.setData({ type: "FeatureCollection", features });
    },

    at(point: PointLike): Thread<Note> | undefined {
      const [feature] = map.queryRenderedFeatures(point, { layers: ["markers"] });
      return feature && drawn.get(String(feature.id));
    },
  };
}
