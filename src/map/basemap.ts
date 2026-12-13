import { Map as MapLibreMap, setWorkerUrl, type LayerSpecification, type StyleSpecification } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { Bounds } from "../geo";
import { BASEMAPS, ESRI_IMAGERY, IMAGERY_PAINT, POSITRON_STYLE, SATELLITE_LABEL_PAINT, SATELLITE_LINE_PAINT, type Basemap } from "../theme";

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

/** Returns a hidden copy of a street map line or text layer, restyled to draw over the imagery, or nothing for any other layer. */
function satelliteCopy(layer: LayerSpecification): LayerSpecification[] {
  const id = `satellite-${layer.id}`;
  if (layer.type === "line") {
    return [{ ...layer, id, layout: { ...layer.layout, visibility: "none" }, paint: { ...layer.paint, ...SATELLITE_LINE_PAINT } }];
  }
  if (layer.type === "symbol" && layer.layout?.["text-field"]) {
    return [{ ...layer, id, layout: { ...layer.layout, visibility: "none" }, paint: { ...layer.paint, ...SATELLITE_LABEL_PAINT } }];
  }
  return [];
}

/** Opens a map framed on the bounds, with the street and satellite basemaps in one style; `show` switches between them by layer visibility. */
export function openMap(container: HTMLElement, bounds: Bounds) {
  const layers: Record<Basemap, string[]> = { map: [], satellite: [] };

  function transformStyle(_previous: StyleSpecification | undefined, style: StyleSpecification): StyleSpecification {
    const streets = style.layers.flatMap(satelliteCopy);
    style.layers.splice(style.layers.findIndex((layer) => layer.id === "building") + 1, 0, BUILDING_OUTLINE);
    layers.map = style.layers.filter((layer) => layer.layout?.visibility !== "none").map((layer) => layer.id);
    style.sources["satellite-imagery"] = {
      type: "raster",
      tiles: [ESRI_IMAGERY.url],
      tileSize: 256,
      maxzoom: 19,
      attribution: ESRI_IMAGERY.attribution,
    };
    style.layers.push(
      { id: "satellite-imagery", type: "raster", source: "satellite-imagery", layout: { visibility: "none" }, paint: IMAGERY_PAINT },
      ...streets,
    );
    layers.satellite = ["satellite-imagery", ...streets.map((layer) => layer.id)];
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
