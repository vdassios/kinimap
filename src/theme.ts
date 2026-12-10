import type { TileLayerOptions } from "leaflet";
import type { Verdict } from "./note";

export const BASEMAPS = ["map", "satellite"] as const;

export type Basemap = (typeof BASEMAPS)[number];

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

export const TILES: Record<Basemap, { url: string; options: TileLayerOptions }[]> = {
  map: [
    {
      url: `${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`,
      options: { maxZoom: 16, attribution: "Map &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors" },
    },
    {
      url: `${ESRI}/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}`,
      options: { maxZoom: 16 },
    },
    {
      url: `${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`,
      options: { minZoom: 17, maxZoom: 21, maxNativeZoom: 19 },
    },
  ],
  satellite: [
    {
      url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`,
      options: {
        maxZoom: 21,
        maxNativeZoom: 19,
        attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community",
      },
    },
    {
      url: `${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`,
      options: { maxZoom: 21, maxNativeZoom: 19, opacity: 0.72, attribution: "Streets &copy; Esri" },
    },
  ],
};

export const TILE_FILTERS: Record<Basemap, string> = {
  map: "grayscale(1) contrast(0.85) brightness(1.06)",
  satellite: "saturate(0.75) brightness(0.88) contrast(1.04)",
};

export const VERDICT_COLOURS: Record<Verdict, string> = { yes: "#059669", maybe: "#d97706", no: "#dc2626" };

export const VERDICT_BUTTON_COLOURS: Record<Verdict, string> = { yes: "#047857", maybe: "#b45309", no: "#dc2626" };

export const MAYBE_DOTS_BACKGROUND = "rgba(217, 119, 6, 0.12)";

export const OVERLAY: Record<Basemap, { unreviewed: string; selected: string; area: string; foundOuter: string; foundInner: string }> = {
  map: { unreviewed: "#2563eb", selected: "#14171a", area: "#334155", foundOuter: "#0f172a", foundInner: "#38bdf8" },
  satellite: { unreviewed: "#38bdf8", selected: "#ffffff", area: "#ffffff", foundOuter: "#ffffff", foundInner: "#38bdf8" },
};

const FILL_OPACITY: Record<Verdict | "unreviewed", number> = { unreviewed: 0.1, yes: 0.28, maybe: 1, no: 0.24 };

/** Returns the stroke and fill of a parcel with the given verdict, as drawn on the given basemap. */
export function verdictStyle(
  verdict: Verdict | null,
  basemap: Basemap,
): { color: string; weight: number; dashArray?: string; fillColor: string; fillOpacity: number } {
  const colour = verdict ? VERDICT_COLOURS[verdict] : OVERLAY[basemap].unreviewed;
  return {
    color: colour,
    weight: 2,
    dashArray: verdict === "maybe" ? "5 4" : undefined,
    fillColor: verdict === "maybe" ? "url(#maybe-dots)" : colour,
    fillOpacity: FILL_OPACITY[verdict ?? "unreviewed"],
  };
}
