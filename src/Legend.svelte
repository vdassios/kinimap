<script lang="ts">
  import Icon from "./Icon.svelte";
  import type { Parcel } from "./NotePopup.svelte";
  import { notesState, verdictOf, type Verdict } from "./notes.svelte";
  import { verdictStyle, type Basemap } from "./theme";

  let {
    parcels,
    basemap,
    open = $bindable(),
    hidden = $bindable(),
  }: { parcels: Parcel[]; basemap: Basemap; open: boolean; hidden: (Verdict | null)[] } = $props();

  function toggle(verdict: Verdict | null) {
    hidden = hidden.includes(verdict) ? hidden.filter((other) => other !== verdict) : [...hidden, verdict];
  }

  const LEGEND: { verdict: Verdict | null; label: string }[] = [
    { verdict: null, label: "Unreviewed" },
    { verdict: "yes", label: "Yes" },
    { verdict: "maybe", label: "Maybe" },
    { verdict: "no", label: "No" },
  ];

  const counts = $derived.by(() => {
    const counts: Record<Verdict | "unreviewed", number> = { unreviewed: 0, yes: 0, maybe: 0, no: 0 };
    for (const parcel of parcels) counts[verdictOf(parcel) ?? "unreviewed"] += 1;
    return counts;
  });
</script>

<section class="legend card" class:open aria-label="Legend">
  <button type="button" class="legend-toggle" aria-expanded={open} onclick={() => (open = !open)}>
    Legend
    <span class="chevron" class:open><Icon path="m6 15 6-6 6 6" size={14} /></span>
  </button>
  {#if open}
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
            onclick={() => toggle(verdict)}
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
  {/if}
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
  .count {
    margin-left: auto;
    padding-left: 12px;
    font-size: 12.5px;
    color: var(--text-muted);
  }
  @media (max-width: 639px) {
    .legend {
      bottom: 56px;
    }
  }
</style>
