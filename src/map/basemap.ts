import {
  Map as MapLibreMap,
  setWorkerUrl,
  type LayerSpecification,
  type RasterSourceSpecification,
  type StyleSpecification,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Bounds } from "../geo";
import { BASEMAPS, ESRI_IMAGERY, ESRI_STREETS, IMAGERY_PAINT, POSITRON_STYLE, type Basemap } from "../theme";

setWorkerUrl(workerUrl);

const BUILDING_OUTLINE: LayerSpecification = {
  id: "building-outline",
  type: "line",
  source: "openmaptiles",
  "source-layer": "building",
  minzoom: 14,
  paint: {
    "line-color": "#c4c4bf",
    "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.4, 16, 0.8, 18, 1.2, 20, 1.8],
  },
};

function esri({ url, attribution }: { url: string; attribution: string }): RasterSourceSpecification {
  return { type: "raster", tiles: [url], tileSize: 256, maxzoom: 19, attribution };
}

/** Opens a map framed on the bounds, with the street and satellite basemaps in one style; `show` switches between them by layer visibility. */
export function openMap(container: HTMLElement, bounds: Bounds) {
  const layers: Record<Basemap, string[]> = { map: [], satellite: ["satellite-imagery", "satellite-streets"] };

  function transformStyle(_previous: StyleSpecification | undefined, style: StyleSpecification): StyleSpecification {
    style.layers.splice(style.layers.findIndex((layer) => layer.id === "building") + 1, 0, BUILDING_OUTLINE);
    layers.map = style.layers.filter((layer) => layer.layout?.visibility !== "none").map((layer) => layer.id);
    style.sources["satellite-imagery"] = esri(ESRI_IMAGERY);
    style.sources["satellite-streets"] = esri(ESRI_STREETS);
    style.layers.push(
      { id: "satellite-imagery", type: "raster", source: "satellite-imagery", layout: { visibility: "none" }, paint: IMAGERY_PAINT },
      {
        id: "satellite-streets",
        type: "raster",
        source: "satellite-streets",
        layout: { visibility: "none" },
        paint: { "raster-opacity": 0.72 },
      },
    );
    return style;
  }

  const map = new MapLibreMap({
    container,
    style: POSITRON_STYLE,
    transformStyle,
    bounds,
    maxZoom: 20,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: { compact: true },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();

  return {
    map,
    show(basemap: Basemap) {
      for (const name of BASEMAPS) {
        for (const id of layers[name]) map.setLayoutProperty(id, "visibility", name === basemap ? "visible" : "none");
      }
    },
  };
}
