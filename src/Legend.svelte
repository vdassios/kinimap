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

  function toggled<T>(list: T[], item: T): T[] {
    return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
  }

  const LEGEND: { verdict: Verdict | null; label: string }[] = [
    { verdict: null, label: "Unreviewed" },
    { verdict: "yes", label: "Yes" },
    { verdict: "maybe", label: "Maybe" },
    { verdict: "no", label: "No" },
  ];

  const filtered = $derived(hidden.length > 0 || Object.values(filters).some((value) => (Array.isArray(value) ? value.length > 0 : value)));

  const counts = $derived.by(() => {
    const counts: Record<Verdict | "unreviewed", number> = { unreviewed: 0, yes: 0, maybe: 0, no: 0 };
    const activity = parcelActivity();
    for (const parcel of parcels) if (passes(parcel, filters, activity)) counts[verdictOf(parcel) ?? "unreviewed"] += 1;
    return counts;
  });
</script>

<section
  class="legend card"
  class:open
  aria-label="Legend"
  {@attach bottomSheet({ header: () => header, isOpen: () => open, setOpen: (value) => (open = value) })}
>
  <button type="button" class="legend-toggle" aria-expanded={open} bind:this={header} onclick={() => (open = !open)}>
    Legend
    <span class="chevron" class:open><Icon path={CHEVRON_UP} size={14} /></span>
  </button>
  <div class="body" inert={!open}>
    <ul>
      {#each LEGEND as { verdict, label } (label)}
        {@const style = verdictStyle(verdict, basemap)}
        {@const shown = !hidden.includes(verdict)}
        <li>
          <button
            type="button"
            class="filter"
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
            <span class="count mono">{counts[verdict ?? "unreviewed"]}</span>
          </button>
        </li>
      {/each}
      <li>
        <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
          <circle cx="11" cy="7" r="5" style:fill="var(--text-muted)" stroke="#ffffff" stroke-width="2" />
        </svg>
        <span>Notes on the map</span>
        <span class="count mono">{notesState.notes.length}</span>
      </li>
    </ul>
    <div class="chips" role="group" aria-label="Filters">
      {#each AREA_RANGES as { label }, index (label)}
        <button
          type="button"
          aria-pressed={filters.areas.includes(index)}
          onclick={() => (filters = { ...filters, areas: toggled(filters.areas, index) })}
        >
          {label}
        </button>
      {/each}
      {#each USES as { code, label, title } (code)}
        <button
          type="button"
          aria-pressed={filters.uses.includes(code)}
          {title}
          onclick={() => (filters = { ...filters, uses: toggled(filters.uses, code) })}
        >
          {label}
        </button>
      {/each}
      <button type="button" aria-pressed={filters.noted} onclick={() => (filters = { ...filters, noted: !filters.noted })}>
        Has notes
      </button>
      <button
        type="button"
        aria-pressed={filters.photographed}
        onclick={() => (filters = { ...filters, photographed: !filters.photographed })}
      >
        Has photos
      </button>
      <button
        type="button"
        aria-pressed={filters.singleProperty}
        title="No horizontal or vertical properties"
        onclick={() => (filters = { ...filters, singleProperty: !filters.singleProperty })}
      >
        Single property
      </button>
      <button
        type="button"
        aria-pressed={filters.recent}
        title="Changed by others since your last visit"
        onclick={() => (filters = { ...filters, recent: !filters.recent })}
      >
        Recent activity
      </button>
      {#if filtered}
        <button
          type="button"
          class="reset"
          onclick={() => {
            filters = NO_FILTERS;
            hidden = [];
          }}
        >
          <Icon path={CLOSE} size={12} />
          Reset filters
        </button>
      {/if}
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
  ul {
    margin: 0;
    padding: 4px 12px 10px;
    border-top: 1px solid var(--border);
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 28px;
    font-size: 13px;
  }
  li svg {
    flex: none;
  }
  .filter {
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
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .filter:hover {
    background: var(--surface-subtle);
  }
  .filter:focus-visible {
    outline-offset: -2px;
  }
  .filter[aria-pressed="false"] svg,
  .filter[aria-pressed="false"] span {
    opacity: 0.4;
  }
  .filter[aria-pressed="false"] span:not(.count) {
    text-decoration: line-through;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    max-width: 260px;
    padding: 10px 12px 12px;
    border-top: 1px solid var(--border);
  }
  .chips button {
    height: 26px;
    padding: 0 10px;
    border: 1px solid var(--border);
    border-radius: 13px;
    background: transparent;
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
    cursor: pointer;
  }
  .chips button:hover:not([aria-pressed="true"]) {
    background: var(--surface-subtle);
  }
  .chips .reset {
    display: flex;
    align-items: center;
    gap: 4px;
    border-style: dashed;
  }
  .chips button[aria-pressed="true"] {
    border-color: var(--text);
    background: var(--text);
    color: #ffffff;
  }
  .count {
    margin-left: auto;
    padding-left: 12px;
    font-size: 12.5px;
    color: var(--text-muted);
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
      min-width: 0;
      transform: none;
    }
    .legend-toggle {
      position: relative;
      height: var(--sheet-peek);
      padding-top: 8px;
    }
    .chevron {
      display: none;
    }
    .legend-toggle::before {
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
    ul {
      display: grid;
      grid-template-columns: 1fr 1fr;
      column-gap: 24px;
    }
    li:last-child {
      grid-column: 1 / -1;
    }
    .chips {
      max-width: none;
    }
  }
</style>
