<script lang="ts">
  import * as L from "leaflet";
  import { flushSync, untrack, type ComponentProps } from "svelte";
  import { geocode } from "./geocode";
  import Icon from "./Icon.svelte";
  import { CLOSE } from "./icons";
  import HomeView from "./HomeView.svelte";
  import Legend from "./Legend.svelte";
  import MapControls from "./MapControls.svelte";
  import DeleteMapDialog from "./DeleteMapDialog.svelte";
  import DeletionLinkDialog from "./DeletionLinkDialog.svelte";
  import NamePrompt from "./NamePrompt.svelte";
  import type { Parcel } from "../shared/parcel";
  import { KAEK_RE } from "../shared/protocol";
  import NotePopup from "./NotePopup.svelte";
  import { NO_FILTERS, passes, type ParcelFilters } from "./filters";
  import {
    changedSinceLastVisit,
    notesState,
    OUTDATED,
    parcelActivity,
    startSync,
    verdictOf,
    type Verdict,
  } from "./notes.svelte";
  import Search from "./Search.svelte";
  import {
    BASEMAPS,
    LOCATION_COLOUR,
    MAYBE_DOTS_BACKGROUND,
    OVERLAY,
    TILE_FILTERS,
    TILES,
    VERDICT_COLOURS,
    verdictStyle,
    type Basemap,
  } from "./theme";
  import { colourOf, hasBeenAskedName, markNameAsked } from "./visitor";

  let map = $state.raw<L.Map>();
  let basemap = $state<Basemap>("map");
  let parcels = $state.raw<Parcel[]>([]);
  let activePopup = $state.raw<Omit<ComponentProps<typeof NotePopup>, "onclose"> | null>(null);
  const popupOpen = $derived(activePopup !== null);
  const selectedKaek = $derived(activePopup?.parcel?.kaek ?? null);
  let foundAt = $state.raw<L.LatLng | null>(null);
  let locateMode = $state<"off" | "shown" | "following">("off");
  let tracking = $derived(locateMode !== "off");
  let here: L.LatLng | undefined;
  let locateMessage = $state("");
  let legendOpen = $state(matchMedia("(min-width: 640px)").matches);
  let hiddenVerdicts = $state<(Verdict | null)[]>([]);
  let filters = $state<ParcelFilters>(NO_FILTERS);
  let namePrompt = $state<"first" | "edit" | null>(hasBeenAskedName() ? null : "first");
  let findPlace: ((query: string) => Promise<string>) | undefined;

  $effect(() => {
    if (notesState.mapId) return untrack(startSync);
  });

  function nameDone() {
    markNameAsked();
    namePrompt = null;
  }

  function stopFollowing() {
    if (locateMode === "following") locateMode = "shown";
  }

  function cycleLocateMode() {
    locateMessage = "";
    if (locateMode === "following") {
      locateMode = "off";
      return;
    }
    locateMode = "following";
    if (here) map?.setView(here, Math.max(map.getZoom(), 18));
  }

  function openPopup(popup: NonNullable<typeof activePopup>, latlng: L.LatLng) {
    activePopup = popup;
    map?.panTo(latlng);
    if (matchMedia("(max-width: 639px)").matches) legendOpen = false;
  }

  function parcelStyle(feature?: GeoJSON.Feature<GeoJSON.Geometry, Parcel>, hovered = false): L.PathOptions {
    const style = verdictStyle(feature ? verdictOf(feature.properties) : null, basemap);
    const selected = feature !== undefined && feature.properties.kaek === selectedKaek;
    return {
      ...style,
      color: selected ? OVERLAY[basemap].selected : style.color,
      weight: style.weight + (hovered ? 1.25 : 0) + (selected ? 1.5 : 0),
      fillOpacity: Math.min(1, style.fillOpacity + (hovered || selected ? 0.1 : 0)),
      bubblingMouseEvents: false,
    };
  }

  function createMap(node: HTMLDivElement) {
    const leaflet = L.map(node, { zoomControl: false }).setView([37.9838, 23.7275], 14);
    map = leaflet;

    const searchAreaLayer = L.geoJSON(undefined, {
      interactive: false,
      style: () => ({ color: OVERLAY[basemap].area, weight: 2, dashArray: "6 5", opacity: 0.75, fill: false }),
    }).addTo(leaflet);
    const tiles = Object.fromEntries(
      BASEMAPS.map((name) => [name, L.layerGroup(TILES[name].map(({ url, options }) => L.tileLayer(url, options)))]),
    ) as Record<Basemap, L.LayerGroup>;
    $effect(() => {
      const layer = tiles[basemap].addTo(leaflet);
      leaflet.getPane("tilePane")!.style.filter = TILE_FILTERS[basemap];
      searchAreaLayer.resetStyle();
      return () => layer.remove();
    });
    const searchArea = fetch("/search-area.geojson")
      .then((response) => response.json())
      .then((area) => {
        searchAreaLayer.addData(area);
        leaflet.fitBounds(searchAreaLayer.getBounds());
        return searchAreaLayer.getBounds();
      });

    const candidates = L.geoJSON<Parcel>(undefined, {
      style: parcelStyle,
      onEachFeature: (feature, layer) => {
        const path = layer as L.Path;
        path.on("click", (event) => {
          openPopup({ parcel: feature.properties, latlng: event.latlng }, event.latlng);
          path.bringToFront();
        });
        path.on("mouseover", () => path.setStyle(parcelStyle(feature, true)));
        path.on("mouseout", () => path.setStyle(parcelStyle(feature)));
      },
    }).addTo(leaflet);
    fetch("/candidates.geojson")
      .then((response) => response.json())
      .then((data: GeoJSON.FeatureCollection<GeoJSON.Geometry, Parcel>) => {
        candidates.addData(data);
        parcels = data.features.map((feature) => feature.properties);
      });
    $effect(() => {
      if (!parcels.length) return;
      candidates.setStyle(parcelStyle);
      const activity = parcelActivity();
      candidates.eachLayer((layer) => {
        const parcel = (layer as L.Polygon<Parcel>).feature!.properties;
        if (hiddenVerdicts.includes(verdictOf(parcel)) || !passes(parcel, filters, activity)) leaflet.removeLayer(layer);
        else leaflet.addLayer(layer);
      });
    });

    const markers = L.layerGroup().addTo(leaflet);
    $effect(() => {
      markers.clearLayers();
      for (const note of notesState.notes) {
        if (note.lat === null || note.lng === null) continue;
        if ((filters.recent && !changedSinceLastVisit(note)) || (filters.photographed && !note.photos)) continue;
        const marker = L.circleMarker([note.lat, note.lng], {
          pane: "markerPane",
          radius: 7,
          color: "#ffffff",
          weight: 2.5,
          fillColor: colourOf(note.visitor),
          fillOpacity: 1,
          bubblingMouseEvents: false,
        });
        marker
          .on("mouseover", () => marker.setRadius(9))
          .on("mouseout", () => marker.setRadius(7))
          .on("click", () => openPopup({ markerId: note.id }, marker.getLatLng()))
          .addTo(markers);
      }
    });

    const found = L.layerGroup().addTo(leaflet);
    $effect(() => {
      found.clearLayers();
      if (!foundAt) return;
      const { foundOuter, foundInner } = OVERLAY[basemap];
      const ring = { radius: 14, fill: false, interactive: false };
      L.circleMarker(foundAt, { ...ring, color: foundOuter, weight: 5 }).addTo(found);
      L.circleMarker(foundAt, { ...ring, color: foundInner, weight: 2 }).addTo(found);
    });

    const located = L.layerGroup().addTo(leaflet);
    $effect(() => {
      if (!tracking) return;
      const found = ({ latlng, accuracy }: L.LocationEvent) => {
        const first = !here;
        here = latlng;
        locateMessage = "";
        located.clearLayers();
        L.circle(latlng, { radius: accuracy, interactive: false, color: LOCATION_COLOUR, weight: 1, fillOpacity: 0.1 }).addTo(located);
        const dot = { pane: "markerPane", interactive: false, fillColor: LOCATION_COLOUR, fillOpacity: 1 };
        L.circleMarker(latlng, { ...dot, radius: 13, stroke: false, fillOpacity: 0.2 }).addTo(located);
        L.circleMarker(latlng, { ...dot, radius: 7, color: "#ffffff", weight: 3 }).addTo(located);
        if (locateMode !== "following" || popupOpen) return;
        if (first) leaflet.setView(latlng, Math.max(leaflet.getZoom(), 18));
        else leaflet.panTo(latlng);
      };
      const failed = ({ code }: L.ErrorEvent) => {
        if (code === 1) locateMessage = "Location access is blocked. Allow it in your browser's site settings.";
        else if (code === 0) locateMessage = "This browser can't share your location.";
        else locateMessage = "Waiting for your location…";
        if (code < 2) locateMode = "off";
      };
      leaflet.on("locationfound", found).on("locationerror", failed);
      leaflet.locate({ watch: true, enableHighAccuracy: true });
      return () => {
        leaflet.stopLocate().off("locationfound", found).off("locationerror", failed);
        located.clearLayers();
        here = undefined;
      };
    });
    leaflet.on("dragstart", stopFollowing);

    findPlace = async (query) => {
      foundAt = null;
      stopFollowing();
      const kaek = query.replace(/\s/g, "");
      if (KAEK_RE.test(kaek)) {
        const parcel = candidates.getLayers().find((layer) => (layer as L.Polygon).feature?.properties.kaek === kaek);
        if (!parcel) return `No candidate parcel has KAEK ${kaek}.`;
        const properties = (parcel as L.Polygon<Parcel>).feature!.properties;
        const verdict = verdictOf(properties);
        hiddenVerdicts = hiddenVerdicts.filter((hidden) => hidden !== verdict);
        if (!passes(properties, filters, parcelActivity())) filters = NO_FILTERS;
        flushSync();
        const bounds = (parcel as L.Polygon).getBounds();
        leaflet.fitBounds(bounds, { maxZoom: 19, animate: false });
        parcel.fire("click", { latlng: bounds.getCenter() });
        return "";
      }
      const bounds = await geocode(query, await searchArea);
      if (!bounds) return "No address found in the municipality.";
      leaflet.fitBounds(bounds, { maxZoom: 19 });
      foundAt = bounds.getCenter();
      return "";
    };

    leaflet.on("click", (event) => openPopup({ latlng: event.latlng }, event.latlng));
    return () => {
      leaflet.remove();
      map = undefined;
    };
  }
</script>

{#if notesState.mapId && !notesState.missing}
  <svg class="patterns" aria-hidden="true">
    <pattern id="maybe-dots" width="8" height="8" patternUnits="userSpaceOnUse">
      <rect width="8" height="8" fill={MAYBE_DOTS_BACKGROUND} />
      <circle cx="4" cy="4" r="1.6" fill={VERDICT_COLOURS.maybe} />
    </pattern>
  </svg>
  <div class="map" {@attach createMap}></div>

  <Search find={(query) => findPlace!(query)} onclear={() => (foundAt = null)} />

  <MapControls
    {map}
    {popupOpen}
    {locateMode}
    {locateMessage}
    bind:basemap
    onlocate={cycleLocateMode}
    onrename={() => (namePrompt = "edit")}
  />

  <Legend {parcels} {basemap} bind:open={legendOpen} bind:hidden={hiddenVerdicts} bind:filters />

  {#if activePopup}
    <NotePopup {...activePopup} onclose={() => (activePopup = null)} />
  {/if}

  {#if notesState.createdDeletionToken}
    <DeletionLinkDialog token={notesState.createdDeletionToken} ondone={() => (notesState.createdDeletionToken = "")} />
  {:else if notesState.pendingDeleteToken}
    <DeleteMapDialog token={notesState.pendingDeleteToken} oncancel={() => (notesState.pendingDeleteToken = "")} />
  {:else if namePrompt}
    <NamePrompt editing={namePrompt === "edit"} ondone={nameDone} />
  {/if}
{:else}
  <HomeView />
{/if}

{#if notesState.outdated}
  <div class="error card" role="alert">
    <span>{OUTDATED}</span>
    <button type="button" class="btn btn-primary" onclick={() => location.reload()}>Reload</button>
  </div>
{:else if notesState.syncError && notesState.mapId && !notesState.missing}
  <div class="error card" role="alert">
    <span>{notesState.syncError}</span>
    <button type="button" class="btn btn-quiet" aria-label="Dismiss" onclick={() => (notesState.syncError = "")}>
      <Icon path={CLOSE} />
    </button>
  </div>
{/if}

<style>
  .map {
    height: 100%;
  }
  .patterns {
    position: absolute;
    width: 0;
    height: 0;
  }
  .error {
    position: absolute;
    top: 12px;
    left: 50%;
    z-index: 1001;
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: min(440px, calc(100vw - 24px));
    padding: 8px 8px 8px 14px;
    border-color: #f3c4c0;
    border-left: 4px solid var(--danger);
    transform: translateX(-50%);
    color: var(--danger);
    font-size: 13px;
    font-weight: 600;
  }
  @media (max-width: 639px) {
    .error {
      top: auto;
      bottom: 104px;
    }
  }
</style>
