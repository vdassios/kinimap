<script lang="ts">
  import * as L from "leaflet";
  import { mount, unmount, untrack, type ComponentProps } from "svelte";
  import NotePopup, { VERDICT_COLOURS, type Parcel } from "./NotePopup.svelte";
  import { mapKey, notesState, refresh, verdictOf } from "./notes.svelte";
  import { colourOf } from "./visitor";

  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

  let candidatesLoaded = $state(false);
  let query = $state("");
  let searchMessage = $state("");
  let findPlace: ((query: string) => Promise<string>) | undefined;

  async function search(event: SubmitEvent) {
    event.preventDefault();
    if (!query.trim() || !findPlace) return;
    searchMessage = "Searching…";
    searchMessage = await findPlace(query.trim()).catch(() => "Search failed. Try again.");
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

  const tagColours = $derived(
    new Map(notesState.notes.filter((note) => note.kaek).map((note) => [note.kaek, colourOf(note.visitor)])),
  );

  function parcelStyle(colours: Map<string | null, string>) {
    return (feature?: GeoJSON.Feature<GeoJSON.Geometry, Parcel>): L.PathOptions => {
      const colour = colours.get(feature?.properties.kaek ?? null);
      const verdict = feature && verdictOf(feature.properties);
      return {
        color: colour ?? "#ffd400",
        weight: 2,
        fillColor: verdict === "maybe" ? "url(#maybe-dots)" : verdict ? VERDICT_COLOURS[verdict] : undefined,
        fillOpacity: verdict === "maybe" ? 1 : verdict ? 0.35 : 0,
        bubblingMouseEvents: false,
      };
    };
  }

  function createMap(node: HTMLDivElement) {
    const map = L.map(node, { zoomControl: false }).setView([37.9838, 23.7275], 14);
    L.control.zoom({ position: "topright" }).addTo(map);
    L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, {
      maxZoom: 21,
      maxNativeZoom: 19,
      attribution: "Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    }).addTo(map);
    L.tileLayer(`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, {
      maxZoom: 21,
      maxNativeZoom: 19,
      attribution: "Streets &copy; Esri",
    }).addTo(map);

    let popup: ReturnType<typeof mount> | undefined;
    let resizeObserver: ResizeObserver | undefined;
    map.on("popupclose", () => {
      resizeObserver?.disconnect();
      if (popup) unmount(popup);
      popup = undefined;
    });
    function openPopup(latlng: L.LatLng, props: Omit<ComponentProps<typeof NotePopup>, "onclose">) {
      map.closePopup();
      const content = document.createElement("div");
      content.addEventListener("click", (event) => event.stopPropagation());
      popup = mount(NotePopup, { target: content, props: { ...props, onclose: () => map.closePopup() } });
      const leafletPopup = L.popup({ minWidth: 260, maxWidth: 320 }).setLatLng(latlng).setContent(content).openOn(map);
      resizeObserver = new ResizeObserver(() => {
        const overflow = (leafletPopup.getElement()?.getBoundingClientRect().top ?? 0) - node.getBoundingClientRect().top;
        if (overflow < 0) map.panBy([0, overflow - 10]);
      });
      resizeObserver.observe(content);
    }

    const searchArea = fetch("/search-area.geojson")
      .then((response) => response.json())
      .then((area) => {
        const outline = L.geoJSON(area, {
          interactive: false,
          style: { color: "#fff", weight: 2, dashArray: "6 6", fill: false },
        }).addTo(map);
        map.fitBounds(outline.getBounds());
        return outline.getBounds();
      });

    const candidates = L.geoJSON<Parcel>(undefined, {
      onEachFeature: (feature, layer) =>
        layer.on("click", (event) => openPopup(event.latlng, { parcel: feature.properties })),
    }).addTo(map);
    fetch("/candidates.geojson")
      .then((response) => response.json())
      .then((data) => {
        candidates.addData(data);
        candidatesLoaded = true;
      });
    $effect(() => {
      if (candidatesLoaded) candidates.setStyle(parcelStyle(tagColours));
    });

    const markers = L.layerGroup().addTo(map);
    $effect(() => {
      markers.clearLayers();
      for (const note of notesState.notes) {
        if (note.lat === null || note.lng === null) continue;
        const latlng = L.latLng(note.lat, note.lng);
        L.circleMarker(latlng, {
          radius: 8,
          color: "#fff",
          weight: 2,
          fillColor: colourOf(note.visitor),
          fillOpacity: 1,
          bubblingMouseEvents: false,
        })
          .on("click", () => openPopup(latlng, { markerId: note.id }))
          .addTo(markers);
      }
    });

    const found = L.layerGroup().addTo(map);
    findPlace = async (query) => {
      found.clearLayers();
      const kaek = query.replace(/\s/g, "");
      if (/^\d{12}$/.test(kaek)) {
        const parcel = candidates.getLayers().find((layer) => (layer as L.Polygon).feature?.properties.kaek === kaek);
        if (!parcel) return `No candidate parcel has KAEK ${kaek}.`;
        const bounds = (parcel as L.Polygon).getBounds();
        map.fitBounds(bounds, { maxZoom: 19, animate: false });
        parcel.fire("click", { latlng: bounds.getCenter() });
        return "";
      }
      const bounds = await geocode(query, await searchArea);
      if (!bounds) return "No address found in the municipality.";
      map.fitBounds(bounds, { maxZoom: 19 });
      L.circleMarker(bounds.getCenter(), { radius: 14, color: "#fff", weight: 3, fill: false, interactive: false }).addTo(found);
      return "";
    };

    map.on("click", (event) => openPopup(event.latlng, { latlng: event.latlng }));
    untrack(refresh);
    const timer = setInterval(refresh, 10_000);
    return () => {
      clearInterval(timer);
      map.remove();
    };
  }
</script>

{#if mapKey}
  <svg class="patterns" aria-hidden="true">
    <pattern id="maybe-dots" width="8" height="8" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="4" r="1.6" fill={VERDICT_COLOURS.maybe} />
    </pattern>
  </svg>
  <div class="map" {@attach createMap}></div>
  <form class="search" onsubmit={search}>
    <input type="search" bind:value={query} placeholder="Address or KAEK" aria-label="Address or KAEK" />
    {#if searchMessage}<p>{searchMessage}</p>{/if}
  </form>
  {#if notesState.error}
    <p class="error">
      {notesState.error}
      {#if notesState.outdated}
        <button onclick={() => location.reload()}>Reload</button>
      {/if}
    </p>
  {/if}
{:else}
  <p class="no-key">This map opens only from the shared link that ends in <code>#k=…</code>.</p>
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
    top: 10px;
    left: 10px;
    z-index: 1000;
    width: min(320px, calc(100% - 80px));
    font-family: sans-serif;
  }
  .search input {
    box-sizing: border-box;
    width: 100%;
    padding: 8px 10px;
    border: 2px solid rgba(0, 0, 0, 0.2);
    border-radius: 4px;
    font-size: 14px;
  }
  .search p {
    margin: 4px 0 0;
    padding: 4px 8px;
    background: #fff;
    border-radius: 4px;
    font-size: 13px;
  }
  .error {
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 1000;
    margin: 0;
    padding: 6px 12px;
    background: #b00020;
    color: #fff;
    border-radius: 4px;
  }
  .no-key {
    padding: 24px;
    font-family: sans-serif;
  }
</style>
