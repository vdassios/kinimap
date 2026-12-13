import type { Verdict } from "../shared/protocol";

export const BASEMAPS = ["map", "satellite"] as const;

export type Basemap = (typeof BASEMAPS)[number];

export const POSITRON_STYLE = "https://tiles.openfreemap.org/styles/positron";

export const ESRI_IMAGERY = {
  url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community",
};

export const IMAGERY_PAINT = { "raster-saturation": -0.25, "raster-brightness-max": 0.88, "raster-contrast": 0.04 };

export const SATELLITE_LINE_PAINT = { "line-opacity": 0.45 };

export const SATELLITE_LABEL_PAINT = { "text-color": "#ffffff", "text-halo-color": "rgba(0,0,0,0.75)", "text-halo-width": 1.4 };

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
