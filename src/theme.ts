import type { TileLayerOptions } from "leaflet";
import type { Verdict } from "../shared/protocol";

export const BASEMAPS = ["map", "satellite"] as const;

export type Basemap = (typeof BASEMAPS)[number];

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

const CARTO_KEY = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? "cb1_5olw_1_9465ee205e2ea7776f4e10a5"
  : "cb1_5olw_2_b142e8692c99ad623b46fcc9";

const CARTO_ATTRIBUTION = "&copy; OpenStreetMap contributors &copy; CARTO";

export const TILES: Record<Basemap, { url: string; options: TileLayerOptions }[]> = {
  map: [
    {
      url: `https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=${CARTO_KEY}`,
      options: { subdomains: "abcd", maxZoom: 21, maxNativeZoom: 18, attribution: CARTO_ATTRIBUTION },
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

export const ROAD_TINT = [253, 250, 243] as const;

/** Keeps every channel value below 253 and maps the rest to the tint's value, so only Positron's near-white roads change colour. */
export function roadTintTable(tint: number): string {
  return Array.from({ length: 256 }, (_, value) => (value >= 253 ? tint : value) / 255).join(" ");
}

export const TILE_FILTERS: Record<Basemap, string> = {
  map: "url(#road-tint)",
  satellite: "saturate(0.75) brightness(0.88) contrast(1.04)",
};

export const VERDICT_COLOURS: Record<Verdict, string> = { yes: "#059669", maybe: "#d97706", no: "#dc2626" };

export const VERDICT_BUTTON_COLOURS: Record<Verdict, string> = { yes: "#047857", maybe: "#b45309", no: "#dc2626" };

export const LOCATION_COLOUR = "#1a73e8";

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
