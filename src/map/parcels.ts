import * as L from "leaflet";
import type { Parcel } from "../../shared/parcel";
import { verdictOf, type Verdict } from "../notes.svelte";
import { OVERLAY, verdictStyle, type Basemap } from "../theme";

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response.json();
}

/** Draws the search area and the candidate parcels; `loaded` settles once both files have loaded or either has failed. */
export function parcelLayers(map: L.Map, onclick: (parcel: Parcel, latlng: L.LatLng) => void) {
  const polygons = new Map<string, L.Polygon<Parcel>>();
  const styledVerdicts = new Map<string, Verdict | null>();
  let basemap: Basemap = "map";
  let selected: string | null = null;

  function style(parcel: Parcel, hovered = false): L.PathOptions {
    const base = verdictStyle(verdictOf(parcel), basemap);
    const isSelected = parcel.kaek === selected;
    return {
      ...base,
      color: isSelected ? OVERLAY[basemap].selected : base.color,
      weight: base.weight + (hovered ? 1.25 : 0) + (isSelected ? 1.5 : 0),
      fillOpacity: Math.min(1, base.fillOpacity + (hovered || isSelected ? 0.1 : 0)),
    };
  }

  const area = L.geoJSON(undefined, {
    interactive: false,
    style: () => ({ color: OVERLAY[basemap].area, weight: 2, dashArray: "6 5", opacity: 0.75, fill: false }),
  }).addTo(map);
  const candidates = L.geoJSON<Parcel>(undefined, {
    style: (feature) => ({ ...style(feature!.properties), bubblingMouseEvents: false }),
    onEachFeature: ({ properties: parcel }, layer) => {
      const polygon = layer as L.Polygon<Parcel>;
      polygons.set(parcel.kaek, polygon);
      styledVerdicts.set(parcel.kaek, verdictOf(parcel));
      polygon
        .on("click", (event) => onclick(parcel, event.latlng))
        .on("mouseover", () => polygon.setStyle(style(parcel, true)))
        .on("mouseout", () => polygon.setStyle(style(parcel)));
    },
  }).addTo(map);

  const areaLoaded = fetchJson<GeoJSON.GeoJsonObject>("/search-area.geojson").then((data) => {
    area.addData(data);
    if (map.hasLayer(area)) map.fitBounds(area.getBounds(), { animate: false });
    return area.getBounds();
  });
  const parcelsLoaded = fetchJson<GeoJSON.FeatureCollection<GeoJSON.Geometry, Parcel>>("/candidates.geojson").then((data) => {
    candidates.addData(data);
    return data.features.map((feature) => feature.properties);
  });

  return {
    loaded: Promise.all([parcelsLoaded, areaLoaded]).then(([parcels, bounds]) => ({ parcels, bounds })),
    find: (kaek: string) => polygons.get(kaek),

    /** Restyles the parcels whose verdict changed, or all of them for a new basemap, and shows only those that pass `visible`. */
    show(next: Basemap, visible: (parcel: Parcel) => boolean) {
      const basemapChanged = next !== basemap;
      basemap = next;
      if (basemapChanged) area.resetStyle();
      for (const [kaek, polygon] of polygons) {
        const parcel = polygon.feature!.properties;
        const verdict = verdictOf(parcel);
        if (basemapChanged || styledVerdicts.get(kaek) !== verdict) {
          polygon.setStyle(style(parcel));
          styledVerdicts.set(kaek, verdict);
        }
        if (visible(parcel)) map.addLayer(polygon);
        else map.removeLayer(polygon);
      }
    },

    /** Restyles only the previously and newly selected parcels, and brings the new one to the front. */
    select(kaek: string | null) {
      const previous = selected === null ? undefined : polygons.get(selected);
      selected = kaek;
      previous?.setStyle(style(previous.feature!.properties));
      const next = kaek === null ? undefined : polygons.get(kaek);
      next?.setStyle(style(next.feature!.properties)).bringToFront();
    },
  };
}
