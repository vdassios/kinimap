<script lang="ts">
  import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
  import { untrack, type ComponentProps } from "svelte";
  import { SEARCH_AREA_BOUNDS, type Parcel } from "../shared/parcel";
  import { KAEK_RE } from "../shared/protocol";
  import DeleteMapDialog from "./DeleteMapDialog.svelte";
  import DeletionLinkDialog from "./DeletionLinkDialog.svelte";
  import { NO_FILTERS, passes, type ParcelFilters } from "./filters";
  import { centreOf, type Bounds } from "./geo";
  import { geocode } from "./geocode";
  import HomeView from "./HomeView.svelte";
  import Icon from "./Icon.svelte";
  import { CLOSE } from "./icons";
  import Legend from "./Legend.svelte";
  import MapControls from "./MapControls.svelte";
  import { openMap } from "./map/basemap";
  import { locator, type LocateMode } from "./map/locate";
  import { markerLayer } from "./map/markers";
  import { parcelLayers } from "./map/parcels";
  import { streetLines } from "./map/streets";
  import NamePrompt from "./NamePrompt.svelte";
  import NotePopup from "./NotePopup.svelte";
  import { notesState, OUTDATED, parcelActivity, startSync, verdictOf, type Verdict } from "./notes.svelte";
  import Search from "./Search.svelte";
  import { MAYBE_DOTS_BACKGROUND, OVERLAY, VERDICT_COLOURS, type Basemap } from "./theme";
  import { hasBeenAskedName, markNameAsked } from "./visitor";

  type LatLng = { lat: number; lng: number };

  const LOAD_FAILED = "The parcels didn't load. Check your connection, then reload the page.";
  const [[south, west], [north, east]] = SEARCH_AREA_BOUNDS;
  const SEARCH_AREA: Bounds = [west, south, east, north];
  const FOUND_RINGS = { "found-outer": 5, "found-inner": 2 };

  let map = $state.raw<MapLibreMap>();
  let basemap = $state<Basemap>("map");
  let parcels = $state.raw<Parcel[]>([]);
  let loadFailed = $state(false);
  let activePopup = $state.raw<Omit<ComponentProps<typeof NotePopup>, "streets" | "onclose"> | null>(null);
  const popupOpen = $derived(activePopup !== null);
  const selectedKaek = $derived(activePopup?.parcel?.kaek ?? null);
  let foundAt = $state.raw<LatLng | null>(null);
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

  function openPopup(popup: NonNullable<typeof activePopup>, latlng: LatLng) {
    activePopup = popup;
    map?.panTo(latlng);
    if (matchMedia("(max-width: 639px)").matches) legendOpen = false;
  }

  function createMap(node: HTMLDivElement) {
    const { map: instance, show } = openMap(node, SEARCH_AREA);
    let styleLoaded = $state(false);
    instance.once("style.load", () => (styleLoaded = true));
    $effect(() => {
      if (styleLoaded) return untrack(() => drawOverlays(instance, show));
    });
    return () => instance.remove();
  }

  function drawOverlays(instance: MapLibreMap, showBasemap: (basemap: Basemap) => void) {
    map = instance;
    $effect(() => showBasemap(basemap));

    const layers = parcelLayers(instance);
    let removed = false;
    layers.loaded.then(
      (loaded) => (parcels = loaded),
      () => (loadFailed = !removed),
    );
    $effect(() => {
      if (!parcels.length) return;
      const activity = parcelActivity();
      layers.show(basemap, (parcel) => !hiddenVerdicts.includes(verdictOf(parcel)) && passes(parcel, filters, activity));
    });
    $effect(() => layers.select(selectedKaek));

    instance.addSource("found", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    for (const [id, width] of Object.entries(FOUND_RINGS)) {
      instance.addLayer({
        id,
        type: "circle",
        source: "found",
        paint: { "circle-radius": 14 - width / 2, "circle-opacity": 0, "circle-stroke-width": width },
      });
    }
    $effect(() => {
      const features = foundAt
        ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [foundAt.lng, foundAt.lat] } }]
        : [];
      instance.getSource<GeoJSONSource>("found")!.setData({ type: "FeatureCollection", features });
    });
    $effect(() => {
      instance.setPaintProperty("found-outer", "circle-stroke-color", OVERLAY[basemap].foundOuter);
      instance.setPaintProperty("found-inner", "circle-stroke-color", OVERLAY[basemap].foundInner);
    });

    const markers = markerLayer(instance);
    $effect(() => markers.draw(notesState.notes, filters));

    tracker = locator(
      instance,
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
        const found = layers.find(kaek);
        if (!found) return `No candidate parcel has KAEK ${kaek}.`;
        const { parcel, bounds } = found;
        const verdict = verdictOf(parcel);
        hiddenVerdicts = hiddenVerdicts.filter((hidden) => hidden !== verdict);
        if (!passes(parcel, filters, parcelActivity())) filters = NO_FILTERS;
        instance.fitBounds(bounds, { maxZoom: 18, animate: false });
        openPopup({ parcel, latlng: centreOf(bounds) }, centreOf(bounds));
        return "";
      }
      const bounds = await geocode(query, SEARCH_AREA);
      if (removed) return "";
      if (!bounds) return "No address found in the municipality.";
      instance.fitBounds(bounds, { maxZoom: 18 });
      foundAt = centreOf(bounds);
      return "";
    };

    instance.on("click", ({ point, lngLat: { lat, lng } }) => {
      const thread = markers.at(point);
      if (thread) return openPopup({ latlng: thread }, thread);
      const parcel = layers.at(point);
      openPopup(parcel ? { parcel, latlng: { lat, lng } } : { latlng: { lat, lng } }, { lat, lng });
    });
    return () => {
      removed = true;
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
    <NotePopup {...activePopup} streets={() => (map ? streetLines(map) : [])} onclose={() => (activePopup = null)} />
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
