import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap, Point, PointLike } from "maplibre-gl";
import { threadsOf, type ParcelFilters, type Thread } from "../filters";
import { changedSinceLastVisit, type Note } from "../notes.svelte";
import { colourOf } from "../visitor";

const STACKED: ExpressionSpecification = [">", ["get", "count"], 1];
const HOVERED: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
const FAR_ZOOM = 12;
const NEAR_ZOOM = 16;
const COUNT_MIN_ZOOM = 14;
const FAR_PIN = { single: 4, stacked: 5, stroke: 1.5 };
const NEAR_PIN = { single: 7, stacked: 10, stroke: 2.5 };
const TOUCH_REACH_PX = 22;
const coarsePointer = matchMedia("(pointer: coarse)");

function pinRadius({ single, stacked, stroke }: typeof NEAR_PIN): ExpressionSpecification {
  return ["+", ["case", STACKED, stacked - stroke / 2, single - stroke / 2], ["case", HOVERED, 2, 0]];
}

/** Adds a layer with a pin for each thread of dropped notes; `draw` redraws it for the given notes and filters, and `at` finds the thread of the pin at a point on the screen, or on a touch screen the nearest pin within a fingertip of it. */
export function markerLayer(map: MapLibreMap) {
  let hoveredId: string | null = null;
  let drawn = new Map<string, Thread<Note>>();
  map.addSource("markers", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "id" });
  map.addLayer({
    id: "markers",
    type: "circle",
    source: "markers",
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], FAR_ZOOM, pinRadius(FAR_PIN), NEAR_ZOOM, pinRadius(NEAR_PIN)],
      "circle-color": ["get", "colour"],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], FAR_ZOOM, FAR_PIN.stroke, NEAR_ZOOM, NEAR_PIN.stroke],
    },
  });
  map.addLayer({
    id: "marker-counts",
    type: "symbol",
    source: "markers",
    minzoom: COUNT_MIN_ZOOM,
    filter: STACKED,
    layout: {
      "text-field": ["to-string", ["get", "count"]],
      "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], COUNT_MIN_ZOOM, 9, NEAR_ZOOM, 11],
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

    at(point: Point): Thread<Note> | undefined {
      const [hit] = map.queryRenderedFeatures(point, { layers: ["markers"] });
      if (hit) return drawn.get(String(hit.id));
      if (!coarsePointer.matches) return undefined;
      const box: [PointLike, PointLike] = [
        [point.x - TOUCH_REACH_PX, point.y - TOUCH_REACH_PX],
        [point.x + TOUCH_REACH_PX, point.y + TOUCH_REACH_PX],
      ];
      let nearest: Thread<Note> | undefined;
      let nearestDistance = TOUCH_REACH_PX;
      for (const feature of map.queryRenderedFeatures(box, { layers: ["markers"] })) {
        const thread = drawn.get(String(feature.id))!;
        const distance = map.project(thread).dist(point);
        if (distance <= nearestDistance) [nearest, nearestDistance] = [thread, distance];
      }
      return nearest;
    },
  };
}
