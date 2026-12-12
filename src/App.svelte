<script lang="ts">
  import * as L from "leaflet";
  import { untrack, type ComponentProps } from "svelte";
  import type { Parcel } from "../shared/parcel";
  import { KAEK_RE } from "../shared/protocol";
  import DeleteMapDialog from "./DeleteMapDialog.svelte";
  import DeletionLinkDialog from "./DeletionLinkDialog.svelte";
  import { NO_FILTERS, passes, type ParcelFilters } from "./filters";
  import { geocode } from "./geocode";
  import HomeView from "./HomeView.svelte";
  import Icon from "./Icon.svelte";
  import { CLOSE } from "./icons";
  import Legend from "./Legend.svelte";
  import MapControls from "./MapControls.svelte";
  import { locator, type LocateMode } from "./map/locate";
  import { markerLayer } from "./map/markers";
  import { parcelLayers } from "./map/parcels";
  import NamePrompt from "./NamePrompt.svelte";
  import NotePopup from "./NotePopup.svelte";
  import { notesState, OUTDATED, parcelActivity, startSync, verdictOf, type Verdict } from "./notes.svelte";
  import Search from "./Search.svelte";
  import { BASEMAPS, MAYBE_DOTS_BACKGROUND, OVERLAY, TILE_FILTERS, TILES, VERDICT_COLOURS, type Basemap } from "./theme";
  import { hasBeenAskedName, markNameAsked } from "./visitor";

  const LOAD_FAILED = "The parcels didn't load. Check your connection, then reload the page.";

  let map = $state.raw<L.Map>();
  let basemap = $state<Basemap>("map");
  let parcels = $state.raw<Parcel[]>([]);
  let loadFailed = $state(false);
  let activePopup = $state.raw<Omit<ComponentProps<typeof NotePopup>, "onclose"> | null>(null);
  const popupOpen = $derived(activePopup !== null);
  const selectedKaek = $derived(activePopup?.parcel?.kaek ?? null);
  let foundAt = $state.raw<L.LatLng | null>(null);
  let locateMode = $state<LocateMode>("off");
  let locateMessage = $state("");
  let tracker: ReturnType<typeof locator> | undefined;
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

  function openPopup(popup: NonNullable<typeof activePopup>, latlng: L.LatLng) {
    activePopup = popup;
    map?.panTo(latlng);
    if (matchMedia("(max-width: 639px)").matches) legendOpen = false;
  }

  function createMap(node: HTMLDivElement) {
    const leaflet = L.map(node, { zoomControl: false }).setView([37.9838, 23.7275], 14);
    leaflet.attributionControl.getContainer()!.tabIndex = 0;
    map = leaflet;

    const tiles = Object.fromEntries(
      BASEMAPS.map((name) => [name, L.layerGroup(TILES[name].map(({ url, options }) => L.tileLayer(url, options)))]),
    ) as Record<Basemap, L.LayerGroup>;
    $effect(() => {
      const layer = tiles[basemap].addTo(leaflet);
      leaflet.getPane("tilePane")!.style.filter = TILE_FILTERS[basemap];
      return () => layer.remove();
    });

    const layers = parcelLayers(leaflet, (parcel, latlng) => openPopup({ parcel, latlng }, latlng));
    const searchArea = layers.loaded.then((loaded) => {
      parcels = loaded.parcels;
      return loaded.bounds;
    });
    let removed = false;
    searchArea.catch(() => (loadFailed = !removed));
    $effect(() => {
      if (!parcels.length) return;
      const activity = parcelActivity();
      layers.show(basemap, (parcel) => !hiddenVerdicts.includes(verdictOf(parcel)) && passes(parcel, filters, activity));
    });
    $effect(() => layers.select(selectedKaek));

    const drawMarkers = markerLayer(leaflet, (markerId, latlng) => openPopup({ markerId }, latlng));
    $effect(() => drawMarkers(notesState.notes, filters));

    const found = L.layerGroup().addTo(leaflet);
    $effect(() => {
      found.clearLayers();
      if (!foundAt) return;
      const { foundOuter, foundInner } = OVERLAY[basemap];
      const ring = { radius: 14, fill: false, interactive: false };
      L.circleMarker(foundAt, { ...ring, color: foundOuter, weight: 5 }).addTo(found);
      L.circleMarker(foundAt, { ...ring, color: foundInner, weight: 2 }).addTo(found);
    });

    tracker = locator(
      leaflet,
      () => popupOpen,
      (mode, message) => {
        locateMode = mode;
        locateMessage = message;
      },
    );

    findPlace = async (query) => {
      foundAt = null;
      tracker?.stopFollowing();
      const kaek = query.replace(/\s/g, "");
      if (KAEK_RE.test(kaek)) {
        const polygon = layers.find(kaek);
        if (!polygon) return `No candidate parcel has KAEK ${kaek}.`;
        const parcel = polygon.feature!.properties;
        const verdict = verdictOf(parcel);
        hiddenVerdicts = hiddenVerdicts.filter((hidden) => hidden !== verdict);
        if (!passes(parcel, filters, parcelActivity())) filters = NO_FILTERS;
        const bounds = polygon.getBounds();
        leaflet.fitBounds(bounds, { maxZoom: 19, animate: false });
        openPopup({ parcel, latlng: bounds.getCenter() }, bounds.getCenter());
        return "";
      }
      const bounds = await geocode(query, await searchArea);
      if (removed) return "";
      if (!bounds) return "No address found in the municipality.";
      leaflet.fitBounds(bounds, { maxZoom: 19 });
      foundAt = bounds.getCenter();
      return "";
    };

    leaflet.on("click", (event) => openPopup({ latlng: event.latlng }, event.latlng));
    return () => {
      removed = true;
      leaflet.remove();
      map = tracker = undefined;
      locateMode = "off";
      locateMessage = "";
      loadFailed = false;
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
    onlocate={() => tracker?.cycle()}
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

{#if notesState.outdated || loadFailed}
  <div class="error card" role="alert">
    <span>{notesState.outdated ? OUTDATED : LOAD_FAILED}</span>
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
