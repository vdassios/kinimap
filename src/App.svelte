<script lang="ts">
  import * as L from "leaflet";
  import { flushSync, mount, unmount, untrack, type ComponentProps } from "svelte";
  import { geocode } from "./geocode";
  import Icon from "./Icon.svelte";
  import { CLOSE, LOCATE, MINUS, PLUS, USER } from "./icons";
  import Legend from "./Legend.svelte";
  import DeleteMapDialog from "./DeleteMapDialog.svelte";
  import DeletionLinkDialog from "./DeletionLinkDialog.svelte";
  import NamePrompt from "./NamePrompt.svelte";
  import type { Parcel } from "../shared/parcel";
  import { KAEK_RE } from "../shared/protocol";
  import NotePopup from "./NotePopup.svelte";
  import { NO_FILTERS, passes, type ParcelFilters } from "./filters";
  import {
    changedSinceLastVisit,
    createMap as createMapInstance,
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
    ROAD_TINT,
    roadTintTable,
    TILE_FILTERS,
    TILES,
    VERDICT_COLOURS,
    verdictStyle,
    type Basemap,
  } from "./theme";
  import { colourOf, hasBeenAskedName, markNameAsked } from "./visitor";

  let map: L.Map | undefined;
  let basemap = $state<Basemap>("map");
  let parcels = $state.raw<Parcel[]>([]);
  let selectedKaek = $state<string | null>(null);
  let popupOpen = $state(false);
  let foundAt = $state.raw<L.LatLng | null>(null);
  let locateMode = $state<"off" | "shown" | "following">("off");
  let tracking = $derived(locateMode !== "off");
  let here: L.LatLng | undefined;
  let locateMessage = $state("");
  let legendOpen = $state(matchMedia("(min-width: 640px)").matches);
  let hiddenVerdicts = $state<(Verdict | null)[]>([]);
  let filters = $state<ParcelFilters>(NO_FILTERS);
  let namePrompt = $state<"first" | "edit" | null>(hasBeenAskedName() ? null : "first");
  let creating = $state(false);
  let createError = $state("");
  let findPlace: ((query: string) => Promise<string>) | undefined;

  $effect(() => {
    if (notesState.mapId) return untrack(startSync);
  });

  function nameDone() {
    markNameAsked();
    namePrompt = null;
  }

  async function create() {
    creating = true;
    const outcome = await createMapInstance();
    creating = false;
    createError = outcome.ok ? "" : outcome.error;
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

    let popup: ReturnType<typeof mount> | undefined;
    let resizeObserver: ResizeObserver | undefined;
    function lockMap(locked: boolean) {
      for (const handler of [leaflet.dragging, leaflet.touchZoom, leaflet.doubleClickZoom, leaflet.scrollWheelZoom, leaflet.boxZoom]) {
        if (locked) handler.disable();
        else handler.enable();
      }
      popupOpen = locked;
    }
    function bandBetweenOverlays(columnWidth: number) {
      const margin = 12;
      const area = node.getBoundingClientRect();
      const columnLeft = area.left + (area.width - columnWidth) / 2;
      let top = area.top;
      let bottom = area.bottom;
      for (const overlay of node.parentElement!.children) {
        const box = overlay.getBoundingClientRect();
        if (overlay === node || box.height === 0) continue;
        if (box.right <= columnLeft || box.left >= columnLeft + columnWidth) continue;
        if (box.top + box.height / 2 < area.top + area.height / 2) top = Math.max(top, box.bottom);
        else bottom = Math.min(bottom, box.top);
      }
      return { top: top + margin, height: bottom - top - 2 * margin };
    }
    leaflet.on("popupclose", () => {
      resizeObserver?.disconnect();
      if (popup) unmount(popup);
      popup = undefined;
      selectedKaek = null;
      lockMap(false);
    });
    function openPopup(latlng: L.LatLng, props: Omit<ComponentProps<typeof NotePopup>, "onclose">) {
      if (popup) {
        if (!notesState.unsaved) leaflet.closePopup();
        return false;
      }
      const content = document.createElement("div");
      if (matchMedia("(max-width: 639px)").matches) {
        legendOpen = false;
        flushSync();
      }
      popup = mount(NotePopup, { target: content, props: { ...props, onclose: () => leaflet.closePopup() } });
      content.addEventListener("click", (event) => event.stopPropagation());
      const leafletPopup = L.popup({ minWidth: 300, maxWidth: 360, closeOnClick: false, autoPan: false })
        .setLatLng(latlng)
        .setContent(content)
        .openOn(leaflet);
      lockMap(true);
      const popupElement = leafletPopup.getElement()!;
      const band = bandBetweenOverlays(popupElement.offsetWidth);
      const tipHeight = popupElement.offsetHeight - content.offsetHeight;
      content.style.setProperty("--popup-max-height", `${band.height - tipHeight}px`);
      resizeObserver = new ResizeObserver(() => {
        const box = popupElement.getBoundingClientRect();
        const area = node.getBoundingClientRect();
        const centerX = area.left + area.width / 2;
        const centerY = band.top + band.height / 2;
        leaflet.panBy([box.left + box.width / 2 - centerX, box.top + box.height / 2 - centerY]);
      });
      resizeObserver.observe(content);
      return true;
    }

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
          if (openPopup(event.latlng, { parcel: feature.properties, latlng: event.latlng })) {
            selectedKaek = feature.properties.kaek;
            path.bringToFront();
          }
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
          .on("click", () => openPopup(marker.getLatLng(), { markerId: note.id }))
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
        leaflet.closePopup();
        parcel.fire("click", { latlng: bounds.getCenter() });
        return "";
      }
      const bounds = await geocode(query, await searchArea);
      if (!bounds) return "No address found in the municipality.";
      leaflet.fitBounds(bounds, { maxZoom: 19 });
      foundAt = bounds.getCenter();
      return "";
    };

    leaflet.on("click", (event) => openPopup(event.latlng, { latlng: event.latlng }));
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
    <filter id="road-tint" color-interpolation-filters="sRGB">
      <feComponentTransfer>
        <feFuncR type="discrete" tableValues={roadTintTable(ROAD_TINT[0])} />
        <feFuncG type="discrete" tableValues={roadTintTable(ROAD_TINT[1])} />
        <feFuncB type="discrete" tableValues={roadTintTable(ROAD_TINT[2])} />
      </feComponentTransfer>
    </filter>
  </svg>
  <div class="map" {@attach createMap}></div>

  <Search find={(query) => findPlace!(query)} onclear={() => (foundAt = null)} />

  <div class="controls">
    <div class="icon-buttons card">
      <button type="button" aria-label="Zoom in" disabled={popupOpen} onclick={() => map?.zoomIn()}><Icon path={PLUS} /></button>
      <button type="button" aria-label="Zoom out" disabled={popupOpen} onclick={() => map?.zoomOut()}><Icon path={MINUS} /></button>
      <button
        type="button"
        class="locate {locateMode}"
        aria-label={{ off: "Show my location", shown: "Follow my location", following: "Stop showing my location" }[locateMode]}
        disabled={popupOpen}
        onclick={cycleLocateMode}><Icon path={LOCATE} /></button
      >
      <button type="button" aria-label="Edit display name" onclick={() => (namePrompt = "edit")}><Icon path={USER} /></button>
    </div>
    <div class="basemaps card" role="group" aria-label="Basemap">
      {#each BASEMAPS as name (name)}
        <button type="button" aria-pressed={basemap === name} onclick={() => (basemap = name)}>
          {name === "map" ? "Map" : "Satellite"}
        </button>
      {/each}
    </div>
    {#if locateMessage}<p class="locate-message card" role="status">{locateMessage}</p>{/if}
  </div>

  <Legend {parcels} {basemap} bind:open={legendOpen} bind:hidden={hiddenVerdicts} bind:filters />

  {#if notesState.createdDeletionToken}
    <DeletionLinkDialog token={notesState.createdDeletionToken} ondone={() => (notesState.createdDeletionToken = "")} />
  {:else if notesState.pendingDeleteToken}
    <DeleteMapDialog token={notesState.pendingDeleteToken} oncancel={() => (notesState.pendingDeleteToken = "")} />
  {:else if namePrompt}
    <NamePrompt editing={namePrompt === "edit"} ondone={nameDone} />
  {/if}
{:else}
  <main class="home">
    <div class="card">
      {#if notesState.mapId}
        <h1>No map at this link</h1>
        <p>The map may have been deleted, or the link may be incomplete.</p>
        <p class="muted">Check the link with the person who shared it.</p>
      {:else}
        <p>Each generated map gets its own unique link.</p>
        <p><strong>Be careful:</strong> anyone with the link can view and edit the map.</p>
        {#if createError}<p class="form-error" role="alert">{createError}</p>{/if}
        <button type="button" class="btn btn-primary" disabled={creating} onclick={create}>
          {creating ? "Creating…" : "Create a map"}
        </button>
      {/if}
    </div>
  </main>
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
  .controls {
    position: absolute;
    top: 12px;
    right: 12px;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }
  .controls button {
    border: 0;
    background: transparent;
    cursor: pointer;
  }
  .icon-buttons {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .icon-buttons button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
  }
  .icon-buttons button + button {
    border-top: 1px solid var(--border);
  }
  .locate.shown,
  .locate.following {
    color: var(--accent);
  }
  .locate.following :global(svg) {
    fill: currentColor;
  }
  .icon-buttons button:disabled {
    color: var(--text-muted);
    opacity: 0.45;
    cursor: default;
  }
  .icon-buttons button:hover:not(:disabled),
  .basemaps button:hover:not([aria-pressed="true"]) {
    background: var(--surface-subtle);
  }
  .icon-buttons button:focus-visible,
  .basemaps button:focus-visible {
    outline-offset: -2px;
  }
  .basemaps {
    display: flex;
    padding: 3px;
    gap: 2px;
  }
  .basemaps button {
    height: 30px;
    padding: 0 10px;
    border-radius: 5px;
    color: var(--text-muted);
    font-size: 12.5px;
    font-weight: 600;
  }
  .basemaps button[aria-pressed="true"] {
    background: var(--text);
    color: #ffffff;
  }
  .locate-message {
    max-width: 220px;
    margin: 0;
    padding: 6px 10px;
    font-size: 12.5px;
    line-height: 1.4;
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
  .home {
    display: grid;
    place-items: center;
    height: 100%;
    padding: 24px;
    background-color: var(--surface-subtle);
    background-image:
      linear-gradient(var(--border) 1px, transparent 1px),
      linear-gradient(90deg, var(--border) 1px, transparent 1px);
    background-size: 32px 32px;
  }
  .home .card {
    max-width: 420px;
    padding: 28px;
  }
  .home h1 {
    margin: 0 0 12px;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .home p {
    margin: 0 0 8px;
    line-height: 1.5;
  }
  .home .muted {
    margin: 0;
    color: var(--text-muted);
    font-size: 13px;
  }
  .home .btn {
    margin-top: 20px;
  }
  @media (max-width: 639px) {
    .error {
      top: auto;
      bottom: 104px;
    }
  }
</style>
