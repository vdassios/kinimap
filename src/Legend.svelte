<script lang="ts">
  import { bottomSheet } from "./bottomSheet";
  import { AREA_RANGES, NO_FILTERS, passes, USES, type ParcelFilters } from "./filters";
  import Icon from "./Icon.svelte";
  import { CHEVRON_UP, CLOSE } from "./icons";
  import type { Parcel } from "../shared/parcel";
  import { notesState, parcelActivity, verdictOf, type Verdict } from "./notes.svelte";
  import { verdictStyle, type Basemap } from "./theme";

  let {
    parcels,
    basemap,
    open = $bindable(),
    hidden = $bindable(),
    filters = $bindable(),
  }: { parcels: Parcel[]; basemap: Basemap; open: boolean; hidden: (Verdict | null)[]; filters: ParcelFilters } = $props();

  let header: HTMLElement;

  type Switch = "noted" | "photographed" | "singleProperty" | "recent";
  type Segment = { label: string; title?: string; selected: boolean; toggle: () => void };

  const VERDICTS: { verdict: Verdict | null; label: string }[] = [
    { verdict: null, label: "Unreviewed" },
    { verdict: "yes", label: "Yes" },
    { verdict: "maybe", label: "Maybe" },
    { verdict: "no", label: "No" },
  ];

  const SWITCHES: { key: Switch; label: string }[] = [
    { key: "noted", label: "With notes" },
    { key: "photographed", label: "With photos" },
    { key: "singleProperty", label: "Not divided into units" },
    { key: "recent", label: "Changed since your last visit" },
  ];

  function toggled<T>(list: T[], item: T): T[] {
    return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
  }

  /** Toggles `item` in a group's selection, and clears it once every option is picked, since that means any. */
  function picked<T>(list: T[], item: T, options: number): T[] {
    const next = toggled(list, item);
    return next.length === options ? [] : next;
  }

  const formatCount = (count: number) => count.toLocaleString("en-US");

  const filtered = $derived(hidden.length > 0 || Object.values(filters).some((value) => (Array.isArray(value) ? value.length > 0 : value)));

  const tally = $derived.by(() => {
    const activity = parcelActivity();
    const verdicts: Record<Verdict | "unreviewed", number> = { unreviewed: 0, yes: 0, maybe: 0, no: 0 };
    for (const parcel of parcels) if (passes(parcel, filters, activity)) verdicts[verdictOf(parcel) ?? "unreviewed"] += 1;
    const shownWith = (applied: ParcelFilters) =>
      parcels.filter((parcel) => !hidden.includes(verdictOf(parcel)) && passes(parcel, applied, activity)).length;
    const switches = Object.fromEntries(SWITCHES.map(({ key }) => [key, shownWith({ ...filters, [key]: true })]));
    return { verdicts, shown: shownWith(filters), switches: switches as Record<Switch, number> };
  });

  const areaSegments: Segment[] = $derived(
    AREA_RANGES.map(({ label }, index) => ({
      label,
      selected: filters.areas.includes(index),
      toggle: () => (filters = { ...filters, areas: picked(filters.areas, index, AREA_RANGES.length) }),
    })),
  );

  const useSegments: Segment[] = $derived(
    USES.map(({ code, label, title }) => ({
      label,
      title,
      selected: filters.uses.includes(code),
      toggle: () => (filters = { ...filters, uses: picked(filters.uses, code, USES.length) }),
    })),
  );
</script>

{#snippet segmented(label: string, segments: Segment[], clear: () => void)}
  <div class="group" role="group" aria-label={label}>
    <span class="section-label" aria-hidden="true">{label}</span>
    <div class="segmented">
      <button type="button" aria-pressed={!segments.some((segment) => segment.selected)} onclick={clear}>Any</button>
      {#each segments as segment (segment.label)}
        <button type="button" aria-pressed={segment.selected} title={segment.title} onclick={segment.toggle}>
          {segment.label}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

<section
  class="legend card"
  class:open
  aria-label="Parcels"
  {@attach bottomSheet({ header: () => header, isOpen: () => open, setOpen: (value) => (open = value) })}
>
  <div class="header" bind:this={header}>
    <button type="button" class="legend-toggle" aria-expanded={open} onclick={() => (open = !open)}>
      Parcels
      <span class="total">
        {filtered ? `${formatCount(tally.shown)} of ${formatCount(parcels.length)}` : formatCount(parcels.length)}
      </span>
      <span class="chevron" class:open><Icon path={CHEVRON_UP} size={14} /></span>
    </button>
    <button
      type="button"
      class="reset"
      style:visibility={filtered ? "visible" : "hidden"}
      aria-label="Reset filters"
      title="Reset filters"
      onclick={() => {
        filters = NO_FILTERS;
        hidden = [];
      }}
    >
      <Icon path={CLOSE} size={14} />
    </button>
  </div>
  <div class="body" inert={!open}>
    <ul class="verdicts">
      {#each VERDICTS as { verdict, label } (label)}
        {@const style = verdictStyle(verdict, basemap)}
        {@const shown = !hidden.includes(verdict)}
        <li>
          <button
            type="button"
            class="verdict"
            aria-pressed={shown}
            title={shown ? `Hide ${label}` : `Show ${label}`}
            onclick={() => (hidden = toggled(hidden, verdict))}
          >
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
            <span>{label}</span>
            <span class="count mono">{formatCount(tally.verdicts[verdict ?? "unreviewed"])}</span>
          </button>
        </li>
      {/each}
    </ul>
    <div class="section">
      {@render segmented("Area, m²", areaSegments, () => (filters = { ...filters, areas: [] }))}
      {@render segmented("Use", useSegments, () => (filters = { ...filters, uses: [] }))}
    </div>
    <div class="section" role="group" aria-labelledby="only-show">
      <span class="section-label" id="only-show">Only show parcels</span>
      <ul class="switches">
        {#each SWITCHES as { key, label } (key)}
          {@const count = tally.switches[key]}
          <li>
            <button
              type="button"
              role="switch"
              aria-checked={filters[key]}
              disabled={!filters[key] && count === 0}
              onclick={() => (filters = { ...filters, [key]: !filters[key] })}
            >
              <span>{label}</span>
              <span class="count mono">{formatCount(count)}</span>
              <span class="track" aria-hidden="true"></span>
            </button>
          </li>
        {/each}
      </ul>
    </div>
    <div class="notes">
      <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
        <circle cx="11" cy="7" r="5" style:fill="var(--text-muted)" stroke="#ffffff" stroke-width="2" />
      </svg>
      <span>Notes on the map</span>
      <span class="count mono">{notesState.notes.length}</span>
    </div>
  </div>
</section>

<style>
  .legend {
    position: absolute;
    bottom: 12px;
    left: 12px;
    z-index: 1000;
    overflow: hidden;
  }
  .legend.open {
    width: 288px;
  }
  .header {
    display: flex;
    align-items: center;
    height: 36px;
    padding-right: 6px;
  }
  .legend-toggle {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 10px;
    height: 100%;
    padding: 0 6px 0 12px;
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
  .total {
    margin-left: auto;
    font-size: 12.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
    text-transform: none;
    color: var(--text);
  }
  .chevron {
    display: flex;
    transition: transform 0.15s;
  }
  .chevron.open {
    transform: rotate(180deg);
  }
  .reset {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }
  .reset:hover {
    background: var(--surface-subtle);
    color: var(--text);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .verdicts {
    padding: 4px 12px 8px;
    border-top: 1px solid var(--border);
  }
  .verdicts li {
    height: 28px;
  }
  .verdict,
  .switches button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: calc(100% + 12px);
    height: 100%;
    margin: 0 -6px;
    padding: 0 6px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    font: inherit;
    font-size: 13px;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .verdict:hover,
  .switches button:hover:not(:disabled) {
    background: var(--surface-subtle);
  }
  .verdict:focus-visible,
  .switches button:focus-visible {
    outline-offset: -2px;
  }
  .verdict svg {
    flex: none;
  }
  .verdict[aria-pressed="false"] svg,
  .verdict[aria-pressed="false"] span {
    opacity: 0.4;
  }
  .verdict[aria-pressed="false"] span:not(.count) {
    text-decoration: line-through;
  }
  .section {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 12px 12px;
    border-top: 1px solid var(--border);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .section-label {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--text-muted);
  }
  .segmented {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--radius-control);
    background: var(--surface-subtle);
  }
  .segmented button {
    flex: 1 1 auto;
    height: 26px;
    padding: 0 6px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    color: var(--text-muted);
    cursor: pointer;
  }
  .segmented button:hover:not([aria-pressed="true"]) {
    color: var(--text);
  }
  .segmented button[aria-pressed="true"] {
    background: var(--surface);
    color: var(--text);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.16);
  }
  .switches {
    margin-top: -4px;
  }
  .switches li {
    height: 30px;
  }
  .switches button:disabled {
    cursor: default;
    opacity: 0.4;
  }
  .track {
    position: relative;
    flex: none;
    width: 28px;
    height: 16px;
    border-radius: 8px;
    background: var(--border);
    transition: background 0.15s;
  }
  .track::after {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.2);
    transition: transform 0.15s;
  }
  [aria-checked="true"] .track {
    background: var(--text);
  }
  [aria-checked="true"] .track::after {
    transform: translateX(12px);
  }
  .notes {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 36px;
    padding: 0 12px;
    border-top: 1px solid var(--border);
    font-size: 13px;
  }
  .count {
    margin-left: auto;
    padding-left: 12px;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  .switches .count {
    padding-left: 8px;
  }
  @media (min-width: 640px) {
    .legend:not(.open) .body {
      display: none;
    }
  }
  @media (max-width: 639px) {
    .legend {
      right: 0;
      bottom: 0;
      left: 0;
      border-bottom: 0;
      border-radius: 16px 16px 0 0;
      transform: translateY(calc(100% - var(--sheet-peek)));
      transition: transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
      touch-action: none;
      user-select: none;
    }
    .legend.open {
      width: auto;
      transform: none;
    }
    .header {
      position: relative;
      height: var(--sheet-peek);
      padding-top: 8px;
    }
    .chevron {
      display: none;
    }
    .header::before {
      content: "";
      position: absolute;
      top: 6px;
      left: 50%;
      width: 36px;
      height: 4px;
      margin-left: -18px;
      border-radius: 2px;
      background: var(--border);
    }
    .verdicts {
      display: grid;
      grid-template-columns: 1fr 1fr;
      column-gap: 24px;
    }
  }
</style>
