<script lang="ts">
  import * as L from "leaflet";
  import { mount, unmount, untrack, type ComponentProps } from "svelte";
  import NotePopup, { VERDICT_COLOURS, type Parcel } from "./NotePopup.svelte";
  import { mapKey, notesState, refresh, verdictOf } from "./notes.svelte";
  import { colourOf } from "./visitor";

  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

  let candidatesLoaded = $state(false);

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
    const map = L.map(node).setView([37.9838, 23.7275], 14);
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

    fetch("/search-area.geojson")
      .then((response) => response.json())
      .then((area) => {
        const outline = L.geoJSON(area, {
          interactive: false,
          style: { color: "#fff", weight: 2, dashArray: "6 6", fill: false },
        }).addTo(map);
        map.fitBounds(outline.getBounds());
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
