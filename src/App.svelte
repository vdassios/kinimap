<script lang="ts">
  import * as L from "leaflet";
  import { mount, unmount, untrack, type ComponentProps } from "svelte";
  import NotePopup, { type Parcel } from "./NotePopup.svelte";
  import { mapKey, notesState, refresh, verdictOf, type Verdict } from "./notes.svelte";
  import {
    BASEMAPS,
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
  import { colourOf, visitorId } from "./visitor";

  const LEGEND: { verdict: Verdict | null; label: string }[] = [
    { verdict: null, label: "Unreviewed" },
    { verdict: "yes", label: "Yes" },
    { verdict: "maybe", label: "Maybe" },
    { verdict: "no", label: "No" },
  ];

  let map: L.Map | undefined;
  let basemap = $state<Basemap>("map");
  let parcels = $state.raw<Parcel[]>([]);
  let selectedKaek = $state<string | null>(null);
  let foundAt = $state.raw<L.LatLng | null>(null);
  let legendOpen = $state(matchMedia("(min-width: 640px)").matches);
  let query = $state("");
  let searching = $state(false);
  let searchMessage = $state("");
  let findPlace: ((query: string) => Promise<string>) | undefined;

  const counts = $derived.by(() => {
    const counts: Record<Verdict | "unreviewed", number> = { unreviewed: 0, yes: 0, maybe: 0, no: 0 };
    for (const parcel of parcels) counts[verdictOf(parcel) ?? "unreviewed"] += 1;
    return counts;
  });
  const pinnedNotes = $derived(notesState.notes.filter((note) => note.lat !== null).length);

  async function search(event: SubmitEvent) {
    event.preventDefault();
    if (!query.trim() || !findPlace) return;
    searching = true;
    searchMessage = "";
    searchMessage = await findPlace(query.trim()).catch(() => "Search failed. Try again.");
    searching = false;
  }

  function clearSearch() {
    query = "";
    searchMessage = "";
    foundAt = null;
  }

  async function geocode(query: string, area: L.LatLngBounds) {
    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "1",
      viewbox: area.toBBoxString(),
      bounded: "1",
      "accept-language": "el",
    });
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
    if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
    const [place]: { boundingbox: [string, string, string, string] }[] = await response.json();
    if (!place) return undefined;
    const [south, north, west, east] = place.boundingbox.map(Number);
    return L.latLngBounds([south, west], [north, east]);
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

    const tiles = Object.fromEntries(
      BASEMAPS.map((name) => [name, L.layerGroup(TILES[name].map(({ url, options }) => L.tileLayer(url, options)))]),
    ) as Record<Basemap, L.LayerGroup>;
    $effect(() => {
      const layer = tiles[basemap].addTo(leaflet);
      leaflet.getPane("tilePane")!.style.filter = TILE_FILTERS[basemap];
      return () => layer.remove();
    });

    let popup: ReturnType<typeof mount> | undefined;
    let resizeObserver: ResizeObserver | undefined;
    leaflet.on("popupclose", () => {
      resizeObserver?.disconnect();
      if (popup) unmount(popup);
      popup = undefined;
      selectedKaek = null;
    });
    function openPopup(latlng: L.LatLng, props: Omit<ComponentProps<typeof NotePopup>, "onclose">) {
      if (popup) {
        if (!notesState.unsaved) leaflet.closePopup();
        return false;
      }
      const content = document.createElement("div");
      content.addEventListener("click", (event) => event.stopPropagation());
      popup = mount(NotePopup, { target: content, props: { ...props, onclose: () => leaflet.closePopup() } });
      const narrow = matchMedia("(max-width: 639px)").matches;
      if (narrow) legendOpen = false;
      const chromeHeight = narrow ? 148 : 64;
      const leafletPopup = L.popup({
        minWidth: 300,
        maxWidth: 360,
        closeOnClick: false,
        autoPanPaddingTopLeft: [12, chromeHeight],
        autoPanPaddingBottomRight: [12, 12],
      })
        .setLatLng(latlng)
        .setContent(content)
        .openOn(leaflet);
      resizeObserver = new ResizeObserver(() => {
        const top = leafletPopup.getElement()?.getBoundingClientRect().top ?? 0;
        const overflow = top - node.getBoundingClientRect().top - chromeHeight;
        if (overflow < 0) leaflet.panBy([0, overflow]);
      });
      resizeObserver.observe(content);
      return true;
    }

    const searchAreaLayer = L.geoJSON(undefined, {
      interactive: false,
      style: () => ({ color: OVERLAY[basemap].area, weight: 2, dashArray: "6 5", opacity: 0.75, fill: false }),
    }).addTo(leaflet);
    $effect(() => {
      const color = OVERLAY[basemap].area;
      searchAreaLayer.setStyle({ color });
    });
    const searchArea = fetch("/search-area.geojson")
      .then((response) => response.json())
      .then((area) => {
        searchAreaLayer.addData(area);
        leaflet.fitBounds(searchAreaLayer.getBounds());
        return searchAreaLayer.getBounds();
      });

    const candidates = L.geoJSON<Parcel>(undefined, {
      style: (feature) => parcelStyle(feature),
      onEachFeature: (feature, layer) => {
        const path = layer as L.Path;
        path.on("click", (event) => {
          if (openPopup(event.latlng, { parcel: feature.properties })) {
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
      if (parcels.length) candidates.setStyle((feature) => parcelStyle(feature));
    });

    const markers = L.layerGroup().addTo(leaflet);
    $effect(() => {
      markers.clearLayers();
      for (const note of notesState.notes) {
        if (note.lat === null || note.lng === null) continue;
        const latlng = L.latLng(note.lat, note.lng);
        const marker = L.circleMarker(latlng, {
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
          .on("click", () => openPopup(latlng, { markerId: note.id }))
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

    findPlace = async (query) => {
      foundAt = null;
      const kaek = query.replace(/\s/g, "");
      if (/^\d{12}$/.test(kaek)) {
        const parcel = candidates.getLayers().find((layer) => (layer as L.Polygon).feature?.properties.kaek === kaek);
        if (!parcel) return `No candidate parcel has KAEK ${kaek}.`;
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
    untrack(refresh);
    const timer = setInterval(refresh, 10_000);
    return () => {
      clearInterval(timer);
      leaflet.remove();
      map = undefined;
    };
  }
</script>

{#snippet icon(path: string, size = 16)}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"><path d={path} /></svg
  >
{/snippet}

{#snippet swatch(verdict: Verdict | null)}
  {@const style = verdictStyle(verdict, basemap)}
  <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
    <rect
      x="1"
      y="1"
      width="20"
      height="12"
      rx="2"
      stroke={style.color}
      stroke-width="2"
      stroke-dasharray={style.dashArray}
      fill={style.fillColor}
      fill-opacity={style.fillOpacity}
    />
  </svg>
{/snippet}

{#if mapKey}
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

  <form class="search" role="search" onsubmit={search}>
    <div class="search-bar card">
      <span class="search-icon">{@render icon("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 3-4.35-4.35")}</span>
      <input type="search" bind:value={query} placeholder="Address or KAEK" aria-label="Address or KAEK" enterkeyhint="search" />
      {#if searching}
        <span class="spinner" role="status" aria-label="Searching"></span>
      {:else if query}
        <button type="button" class="clear" aria-label="Clear search" onclick={clearSearch}>{@render icon("M18 6 6 18M6 6l12 12", 14)}</button>
      {/if}
    </div>
    {#if searchMessage}<p class="search-message card" role="status">{searchMessage}</p>{/if}
  </form>

  <div class="controls">
    <div class="zoom card">
      <button type="button" aria-label="Zoom in" onclick={() => map?.zoomIn()}>{@render icon("M12 5v14M5 12h14")}</button>
      <button type="button" aria-label="Zoom out" onclick={() => map?.zoomOut()}>{@render icon("M5 12h14")}</button>
    </div>
    <div class="basemaps card" role="group" aria-label="Basemap">
      {#each BASEMAPS as name (name)}
        <button type="button" aria-pressed={basemap === name} onclick={() => (basemap = name)}>
          {name === "map" ? "Map" : "Satellite"}
        </button>
      {/each}
    </div>
  </div>

  <section class="legend card" class:open={legendOpen} aria-label="Legend">
    <button type="button" class="legend-toggle" aria-expanded={legendOpen} onclick={() => (legendOpen = !legendOpen)}>
      Legend
      <span class="chevron" class:open={legendOpen}>{@render icon("m6 15 6-6 6 6", 14)}</span>
    </button>
    {#if legendOpen}
      <ul>
        {#each LEGEND as { verdict, label } (label)}
          <li>
            {@render swatch(verdict)}
            <span>{label}</span>
            <span class="count mono">{counts[verdict ?? "unreviewed"]}</span>
          </li>
        {/each}
        <li>
          <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
            <circle cx="11" cy="7" r="5" fill={colourOf(visitorId)} stroke="#ffffff" stroke-width="2" />
          </svg>
          <span>Notes on the map</span>
          <span class="count mono">{pinnedNotes}</span>
        </li>
      </ul>
    {/if}
  </section>

  {#if notesState.error}
    <div class="error card" role="alert">
      <span>{notesState.error}</span>
      {#if notesState.outdated}
        <button type="button" class="btn btn-primary" onclick={() => location.reload()}>Reload</button>
      {/if}
    </div>
  {/if}
{:else}
  <main class="no-key">
    <div class="card">
      <h1>Athens property map</h1>
      <p>This map opens only from the shared link that ends in <code class="mono">#k=…</code>.</p>
      <p class="muted">Ask the person who shared the map for the full link.</p>
    </div>
  </main>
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
  .search {
    position: absolute;
    top: 12px;
    left: 12px;
    z-index: 1000;
    width: min(340px, calc(100vw - 88px));
  }
  .search-bar {
    display: flex;
    align-items: center;
    height: 42px;
    padding: 0 6px 0 12px;
  }
  .search-bar:focus-within {
    border-color: var(--accent);
    box-shadow:
      0 0 0 3px rgba(37, 99, 235, 0.2),
      var(--shadow);
  }
  .search-icon {
    display: flex;
    color: var(--text-muted);
  }
  .search input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0 8px;
    border: 0;
    background: transparent;
    font-size: 14px;
    outline: none;
  }
  .search input::placeholder {
    color: var(--text-muted);
  }
  .search input::-webkit-search-cancel-button {
    appearance: none;
  }
  .clear {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }
  .clear:hover {
    background: var(--surface-subtle);
    color: var(--text);
  }
  .spinner {
    width: 16px;
    height: 16px;
    margin: 0 7px;
    border: 2px solid var(--border);
    border-top-color: var(--text);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .search-message {
    display: inline-block;
    margin: 6px 0 0;
    padding: 5px 10px;
    border-radius: 999px;
    font-size: 12.5px;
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
  .zoom {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .zoom button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border: 0;
    background: transparent;
    cursor: pointer;
  }
  .zoom button + button {
    border-top: 1px solid var(--border);
  }
  .zoom button:hover,
  .basemaps button:hover:not([aria-pressed="true"]) {
    background: var(--surface-subtle);
  }
  .zoom button:focus-visible,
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
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--text-muted);
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .basemaps button[aria-pressed="true"] {
    background: var(--text);
    color: #ffffff;
  }
  .legend {
    position: absolute;
    bottom: 12px;
    left: 12px;
    z-index: 1000;
    overflow: hidden;
  }
  .legend.open {
    min-width: 200px;
  }
  .legend-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    height: 36px;
    padding: 0 10px 0 12px;
    border: 0;
    background: transparent;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-muted);
    cursor: pointer;
  }
  .legend-toggle:focus-visible {
    outline-offset: -2px;
  }
  .chevron {
    display: flex;
    transition: transform 0.15s;
  }
  .chevron.open {
    transform: rotate(180deg);
  }
  .legend ul {
    margin: 0;
    padding: 4px 12px 10px;
    border-top: 1px solid var(--border);
    list-style: none;
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 28px;
    font-size: 13px;
  }
  .legend li svg {
    flex: none;
  }
  .count {
    margin-left: auto;
    padding-left: 12px;
    font-size: 12.5px;
    color: var(--text-muted);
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
  .no-key {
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
  .no-key .card {
    max-width: 420px;
    padding: 28px;
  }
  .no-key h1 {
    margin: 0 0 12px;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .no-key p {
    margin: 0 0 8px;
    line-height: 1.5;
  }
  .no-key code {
    padding: 2px 8px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-subtle);
    font-size: 13px;
  }
  .no-key .muted {
    margin: 0;
    color: var(--text-muted);
    font-size: 13px;
  }
  @media (max-width: 639px) {
    .legend {
      bottom: 56px;
    }
    .error {
      top: auto;
      bottom: 104px;
    }
  }
</style>
