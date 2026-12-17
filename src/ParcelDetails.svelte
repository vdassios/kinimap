<script lang="ts" module>
  import type { Parcel } from "../shared/parcel";
  import { VERDICTS, type Verdict } from "../shared/protocol";
  import { viewpointFacing, webMercator, type LngLat } from "./geo";

  const STREET_REACH_M = 100;

  function ktimatologioLink(latlng: { lat: number; lng: number }) {
    const { x, y } = webMercator(latlng);
    return `https://maps.ktimatologio.gr/?locale=el#widget_6=center:${x.toFixed(2)}%2C${y.toFixed(2)}%2C102100,level:20`;
  }

  function streetViewLink(target: { lat: number; lng: number }, streets: LngLat[][]) {
    const view = viewpointFacing(target, streets, STREET_REACH_M);
    const { lat, lng } = view ?? target;
    const heading = view ? `&heading=${Math.round(view.heading)}` : "";
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(7)},${lng.toFixed(7)}${heading}`;
  }
</script>

<script lang="ts">
  import Icon from "./Icon.svelte";
  import { CHECK, COPY, VERDICT_ICONS } from "./icons";
  import { saveVerdict, verdictOf } from "./notes.svelte";
  import { copyText } from "./storage";
  import { VERDICT_BUTTON_COLOURS } from "./theme";

  interface Props {
    parcel: Parcel;
    latlng?: { lat: number; lng: number };
    streets: () => LngLat[][];
  }

  let { parcel, latlng, streets }: Props = $props();

  let copied = $state(false);
  let error = $state("");
  let loadedStreets = $state.raw<LngLat[][]>([]);

  function loadStreets() {
    loadedStreets = streets();
  }

  $effect(loadStreets);

  const current = $derived(verdictOf(parcel));

  const links = $derived([
    {
      label: "Κτηματολόγιο",
      href: ktimatologioLink,
      title: "Opens the Ktimatologio map on this parcel and copies its KAEK",
      onclick: copyKaek,
    },
    {
      label: "Street View",
      href: (target: { lat: number; lng: number }) => streetViewLink(target, loadedStreets),
      title: "Opens Google Street View on the street nearest this parcel, facing it",
    },
  ]);

  async function copyKaek() {
    if (!(await copyText(parcel.kaek))) return;
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  async function chooseVerdict(verdict: Verdict) {
    const outcome = await saveVerdict(parcel.kaek, current === verdict ? null : verdict);
    error = outcome.ok ? "" : outcome.error;
  }
</script>

<header>
  <span class="eyebrow">ΚΑΕΚ</span>
  <div class="links">
    {#each links as link (link.label)}
      <a
        class="pill"
        href={latlng && link.href(latlng)}
        target="_blank"
        rel="noopener noreferrer"
        title={link.title}
        onpointerdown={loadStreets}
        onfocus={loadStreets}
        onclick={link.onclick}>{link.label} ↗</a
      >
    {/each}
  </div>
  <button type="button" class="kaek mono" onclick={copyKaek} aria-label="Copy KAEK {parcel.kaek}">
    {parcel.kaek}
    {#if copied}
      <span class="copied"><Icon path={CHECK} size={13} stroke={2.25} /> Copied</span>
    {:else}
      <span class="copy"><Icon path={COPY} size={13} stroke={2.25} /></span>
    {/if}
  </button>
</header>

<dl class="metrics">
  <div>
    <dt>Έκταση</dt>
    <dd class="mono">{parcel.area_m2} m²</dd>
  </div>
  <div>
    <dt>Περίμετρος</dt>
    <dd class="mono">{parcel.perimeter_m} m</dd>
  </div>
  <div class="wide">
    <dt>Κύρια χρήση</dt>
    <dd>{parcel.use} · {parcel.use_code} · {parcel.percentage}%</dd>
  </div>
  <div class="wide">
    <dt>Ιδιοκτησίες</dt>
    <dd>Κάθετες: {parcel.prop_vert} · Οριζόντιες: {parcel.prop_hor}</dd>
  </div>
</dl>

<section class="neighbours">
  <h3>Γειτονικές χρήσεις ({parcel.neighbour_count})</h3>
  {#if parcel.neighbour_uses.length}
    <ul class="chips">
      {#each parcel.neighbour_uses as use (use)}<li>{use}</li>{/each}
    </ul>
  {/if}
  {#if parcel.no_use_neighbour_count > 0}
    <p class="hint">
      {parcel.no_use_neighbour_count === 1 ? "1 neighbour has" : `${parcel.no_use_neighbour_count} neighbours have`} no recorded use, so this
      parcel starts as MAYBE.
    </p>
  {/if}
</section>

<div class="verdicts" role="group" aria-label="Verdict">
  {#each VERDICTS as verdict (verdict)}
    <button
      type="button"
      aria-pressed={current === verdict}
      style:--colour={VERDICT_BUTTON_COLOURS[verdict]}
      onclick={() => chooseVerdict(verdict)}><Icon path={VERDICT_ICONS[verdict]} size={14} stroke={2.25} />{verdict.toUpperCase()}</button
    >
  {/each}
</div>

{#if error}
  <p class="notice" role="alert">{error}</p>
{/if}

<style>
  header {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: baseline;
    padding-right: 36px;
  }
  .eyebrow,
  dt,
  h3 {
    display: block;
    margin: 0 0 3px;
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .kaek {
    grid-column: 1 / -1;
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-left: -6px;
    padding: 2px 6px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: 0.01em;
    cursor: pointer;
  }
  .kaek:hover {
    background: var(--surface-subtle);
  }
  .copy {
    display: flex;
    color: var(--text-muted);
  }
  .copied {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: #047857;
    font-family: var(--font-ui);
    font-size: 11.5px;
    font-weight: 600;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .pill {
    padding: 4px 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-subtle);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }
  .pill:hover {
    border-color: var(--border-strong);
  }
  .metrics {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 0;
    border-top: 1px solid var(--border);
  }
  .metrics div {
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  .metrics .wide {
    grid-column: 1 / -1;
  }
  dd {
    margin: 0;
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .chips li {
    padding: 2px 9px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-subtle);
    font-size: 12px;
  }
  .hint {
    margin-top: 8px;
    padding: 6px 10px;
    border-left: 3px solid #d97706;
    border-radius: 0 var(--radius-control) var(--radius-control) 0;
    background: #fdf6ec;
    color: #7c3d06;
    font-size: 12px;
  }
  .verdicts {
    display: flex;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-control);
    overflow: hidden;
  }
  .verdicts button {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 36px;
    border: 0;
    background: var(--surface);
    color: var(--colour);
    font-size: 12.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    cursor: pointer;
  }
  .verdicts button + button {
    border-left: 1px solid var(--border-strong);
  }
  .verdicts button:hover:not([aria-pressed="true"]) {
    background: var(--surface-subtle);
  }
  .verdicts button:focus-visible {
    outline-offset: -3px;
  }
  .verdicts button[aria-pressed="true"] {
    background: var(--colour);
    color: #ffffff;
  }
  .verdicts button[aria-pressed="true"]:focus-visible {
    outline-color: #ffffff;
  }
</style>
