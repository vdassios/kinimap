import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MapLibreMap, PointLike } from "maplibre-gl";
import type { Parcel } from "../../shared/parcel";
import { boundsOf, type Bounds, type LngLat } from "../geo";
import { verdictOf, type Verdict } from "../notes.svelte";
import { MAYBE_DOTS_BACKGROUND, OVERLAY, VERDICT_COLOURS, verdictStyle, type Basemap } from "../theme";

type ParcelFeature = { type: "Feature"; geometry: { type: "Polygon"; coordinates: LngLat[][] }; properties: Parcel };

type Drawn = { parcel: Parcel; bounds: Bounds; verdict: Verdict | null; visible: boolean };

type PaintProperty = Parameters<MapLibreMap["setPaintProperty"]>[1];

const FILLS = ["parcels-fill", "parcels-maybe-fill"];

const hovered: ExpressionSpecification = ["boolean", ["feature-state", "hover"], false];
const selected: ExpressionSpecification = ["boolean", ["feature-state", "selected"], false];
const isMaybe: ExpressionSpecification = ["==", ["get", "verdict"], "maybe"];
const isVisible: ExpressionSpecification = ["==", ["get", "visible"], true];

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response.json();
}

function maybeDots(): { image: ImageData; pixelRatio: number } {
  const size = Math.round(8 * devicePixelRatio);
  const context = new OffscreenCanvas(size, size).getContext("2d")!;
  context.scale(size / 8, size / 8);
  context.fillStyle = MAYBE_DOTS_BACKGROUND;
  context.fillRect(0, 0, 8, 8);
  context.fillStyle = VERDICT_COLOURS.maybe;
  context.beginPath();
  context.arc(4, 4, 1.6, 0, 2 * Math.PI);
  context.fill();
  return { image: context.getImageData(0, 0, size, size), pixelRatio: size / 8 };
}

function byVerdict(basemap: Basemap, pick: (style: ReturnType<typeof verdictStyle>) => string | number): ExpressionSpecification {
  const of = (verdict: Verdict | null) => pick(verdictStyle(verdict, basemap));
  return ["match", ["get", "verdict"], "yes", of("yes"), "maybe", of("maybe"), "no", of("no"), of(null)];
}

function layers(basemap: Basemap): LayerSpecification[] {
  const maybe = verdictStyle("maybe", basemap);
  const dashes = maybe.dashArray!.split(" ").map((length) => Number(length) / maybe.weight);
  const dashArray: ExpressionSpecification = ["case", isMaybe, ["literal", dashes], ["literal", [1, 0]]];
  const width: ExpressionSpecification = ["+", maybe.weight, ["case", hovered, 1.25, 0], ["case", selected, 1.5, 0]];
  return [
    {
      id: "search-area",
      type: "line",
      source: "search-area",
      paint: { "line-color": OVERLAY[basemap].area, "line-width": 2, "line-dasharray": [3, 2.5], "line-opacity": 0.75 },
    },
    {
      id: "parcels-fill",
      type: "fill",
      source: "parcels",
      filter: ["all", isVisible, ["!", isMaybe]],
      paint: {
        "fill-color": byVerdict(basemap, (style) => style.color),
        "fill-opacity": ["+", byVerdict(basemap, (style) => style.fillOpacity), ["case", ["any", hovered, selected], 0.1, 0]],
      },
    },
    {
      id: "parcels-maybe-fill",
      type: "fill",
      source: "parcels",
      filter: ["all", isVisible, isMaybe],
      paint: { "fill-pattern": "maybe-dots", "fill-opacity": maybe.fillOpacity },
    },
    {
      id: "parcels-outline",
      type: "line",
      source: "parcels",
      filter: isVisible,
      paint: {
        "line-color": byVerdict(basemap, (style) => style.color),
        "line-width": width,
        "line-dasharray": dashArray,
      },
    },
    {
      id: "parcels-selected",
      type: "line",
      source: "parcels",
      filter: ["==", ["get", "kaek"], ""],
      paint: { "line-color": OVERLAY[basemap].selected, "line-width": width, "line-dasharray": dashArray },
    },
  ];
}

/** Draws the search area and the candidate parcels; `loaded` settles once both files have loaded or either has failed. */
export function parcelLayers(map: MapLibreMap) {
  const drawn = new Map<string, Drawn>();
  let basemap: Basemap = "map";
  let selectedKaek: string | null = null;
  let hoveredKaek: string | null = null;

  const { image, pixelRatio } = maybeDots();
  map.addImage("maybe-dots", image, { pixelRatio });
  map.addSource("search-area", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addSource("parcels", { type: "geojson", data: { type: "FeatureCollection", features: [] }, promoteId: "kaek" });
  for (const layer of layers(basemap)) map.addLayer(layer);
  const source = map.getSource<GeoJSONSource>("parcels")!;

  function setState(kaek: string | null, state: { hover?: boolean; selected?: boolean }) {
    if (kaek !== null) map.setFeatureState({ source: "parcels", id: kaek }, state);
  }

  map.on("mousemove", FILLS, (event) => {
    map.getCanvas().style.cursor = "pointer";
    const kaek = String(event.features![0].id);
    if (kaek === hoveredKaek) return;
    setState(hoveredKaek, { hover: false });
    setState((hoveredKaek = kaek), { hover: true });
  });
  map.on("mouseleave", FILLS, () => {
    map.getCanvas().style.cursor = "";
    setState(hoveredKaek, { hover: false });
    hoveredKaek = null;
  });

  const areaLoaded = fetchJson<object>("/search-area.geojson").then((data) => map.getSource<GeoJSONSource>("search-area")!.setData(data));
  const parcelsLoaded = fetchJson<{ features: ParcelFeature[] }>("/candidates.geojson").then((data) => {
    const features = data.features.map(({ geometry, properties: parcel }) => {
      const entry = { parcel, bounds: boundsOf(geometry.coordinates), verdict: verdictOf(parcel), visible: true };
      drawn.set(parcel.kaek, entry);
      return { type: "Feature" as const, geometry, properties: { kaek: parcel.kaek, verdict: entry.verdict, visible: true } };
    });
    source.setData({ type: "FeatureCollection", features });
    return data.features.map((feature) => feature.properties);
  });

  return {
    loaded: Promise.all([parcelsLoaded, areaLoaded]).then(([parcels]) => parcels),
    find: (kaek: string) => drawn.get(kaek),

    /** Returns the topmost parcel drawn at a point on the screen. */
    at(point: PointLike) {
      const [feature] = map.queryRenderedFeatures(point, { layers: FILLS });
      return feature && drawn.get(String(feature.id))?.parcel;
    },

    /** Repaints for a new basemap, and sends the map only the parcels whose verdict or visibility changed. */
    show(next: Basemap, visible: (parcel: Parcel) => boolean) {
      if (next !== basemap) {
        basemap = next;
        for (const layer of layers(basemap)) {
          for (const [name, value] of Object.entries(layer.paint ?? {})) map.setPaintProperty(layer.id, name as PaintProperty, value);
        }
      }
      const update = [];
      for (const entry of drawn.values()) {
        const verdict = verdictOf(entry.parcel);
        const shown = visible(entry.parcel);
        if (verdict === entry.verdict && shown === entry.visible) continue;
        entry.verdict = verdict;
        entry.visible = shown;
        const addOrUpdateProperties = [
          { key: "verdict", value: verdict },
          { key: "visible", value: shown },
        ];
        update.push({ id: entry.parcel.kaek, addOrUpdateProperties });
      }
      if (update.length) source.updateData({ update });
    },

    /** Marks the selected parcel and outlines it on top of its neighbours. */
    select(kaek: string | null) {
      setState(selectedKaek, { selected: false });
      setState((selectedKaek = kaek), { selected: true });
      map.setFilter("parcels-selected", ["all", isVisible, ["==", ["get", "kaek"], kaek ?? ""]]);
    },
  };
}
