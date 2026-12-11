<script lang="ts">
  import { tick } from "svelte";
  import type { Parcel } from "../shared/parcel";
  import NoteComposer from "./NoteComposer.svelte";
  import NoteItem from "./NoteItem.svelte";
  import { notesState, type Note } from "./notes.svelte";
  import ParcelDetails from "./ParcelDetails.svelte";
  import PhotoLightbox from "./PhotoLightbox.svelte";

  interface Props {
    parcel?: Parcel;
    latlng?: { lat: number; lng: number };
    markerId?: string;
    onclose: () => void;
  }

  let { parcel, latlng, markerId, onclose }: Props = $props();

  const notes = $derived(
    notesState.notes.filter((note) => (parcel ? note.kaek === parcel.kaek : note.id === markerId)),
  );
  const place = $derived(
    parcel
      ? { kaek: parcel.kaek, lat: null, lng: null }
      : latlng
        ? { kaek: null, lat: latlng.lat, lng: latlng.lng }
        : null,
  );

  let draft = $state("");
  let pending = $state.raw<Blob[]>([]);
  let editing = $state.raw<Note | null>(null);
  let editText = $state("");
  let viewing = $state.raw<(string | Promise<string>)[] | null>(null);
  let viewingIndex = $state(0);
  let notesList = $state<HTMLUListElement>();

  const shown = $derived(editing && !notes.some((note) => note.id === editing?.id) ? [...notes, editing] : notes);

  $effect(() => {
    if (markerId && shown.length === 0) onclose();
  });

  $effect(() => {
    notesState.unsaved = draft.trim() !== "" || pending.length > 0 || (editing !== null && editText !== editing.text);
    return () => (notesState.unsaved = false);
  });

  function view(photos: (string | Promise<string>)[], index: number) {
    viewing = photos;
    viewingIndex = index;
  }

  async function added() {
    if (!parcel) return onclose();
    await tick();
    notesList?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
</script>

<div class="popup">
  {#if parcel}
    <ParcelDetails {parcel} {latlng} />
  {/if}

  {#if shown.length}
    <ul class="notes" bind:this={notesList}>
      {#each shown as note (note.id)}
        <NoteItem {note} bind:editing bind:editText onview={view} />
      {/each}
    </ul>
  {/if}

  {#if place}
    <NoteComposer {place} bind:draft bind:pending onview={view} onadded={added} />
  {/if}

  {#if viewing}
    <PhotoLightbox photos={viewing} bind:index={viewingIndex} onclose={() => (viewing = null)} />
  {/if}
</div>

<style>
  .popup {
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-height: var(--popup-max-height);
    padding: 16px;
    overflow-y: auto;
    overscroll-behavior: contain;
    font-size: 13px;
  }
  .popup > :global(*) {
    flex-shrink: 0;
  }
  .notes {
    display: flex;
    flex-direction: column;
    flex-shrink: 1;
    min-height: 64px;
    max-height: 260px;
    margin: 0 -12px 0 -4px;
    padding: 0 12px 0 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  @media (max-width: 639px) {
    .notes {
      flex-shrink: 0;
      max-height: none;
      overflow: visible;
    }
  }
</style>
