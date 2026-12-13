<script lang="ts">
  import type { Map as MapLibreMap } from "maplibre-gl";
  import Icon from "./Icon.svelte";
  import { LOCATE, MINUS, PLUS, USER } from "./icons";
  import type { LocateMode } from "./map/locate";
  import { BASEMAPS, type Basemap } from "./theme";

  interface Props {
    map: MapLibreMap | undefined;
    popupOpen: boolean;
    locateMode: LocateMode;
    locateMessage: string;
    basemap: Basemap;
    onlocate: () => void;
    onrename: () => void;
  }

  let { map, popupOpen, locateMode, locateMessage, basemap = $bindable(), onlocate, onrename }: Props = $props();
</script>

<div class="controls">
  <div class="icon-buttons card">
    <button type="button" aria-label="Zoom in" disabled={popupOpen} onclick={() => map?.zoomIn()}><Icon path={PLUS} /></button>
    <button type="button" aria-label="Zoom out" disabled={popupOpen} onclick={() => map?.zoomOut()}><Icon path={MINUS} /></button>
    <button
      type="button"
      class="locate {locateMode}"
      aria-label={{ off: "Show my location", shown: "Follow my location", following: "Stop showing my location" }[locateMode]}
      disabled={popupOpen}
      onclick={onlocate}><Icon path={LOCATE} /></button
    >
    <button type="button" aria-label="Edit display name" onclick={onrename}><Icon path={USER} /></button>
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

<style>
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
</style>
