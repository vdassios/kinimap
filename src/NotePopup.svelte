<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import type { Parcel } from "../shared/parcel";
  import Icon from "./Icon.svelte";
  import { bottomSheet, MOBILE, scrollWhenFull, slideOut } from "./bottomSheet";
  import { CLOSE } from "./icons";
  import { modal } from "./modal";
  import NoteComposer from "./NoteComposer.svelte";
  import NoteItem from "./NoteItem.svelte";
  import type { LngLat } from "./geo";
  import { notesState, type Note } from "./notes.svelte";
  import ParcelDetails from "./ParcelDetails.svelte";
  import type { PhotoSet, PreparedPhoto } from "./photo";
  import PhotoLightbox from "./PhotoLightbox.svelte";

  interface Props {
    parcel?: Parcel;
    latlng?: { lat: number; lng: number };
    streets: () => LngLat[][];
    onclose: () => void;
  }

  let { parcel, latlng, streets, onclose }: Props = $props();

  const notes = $derived(
    notesState.notes.filter((note) =>
      parcel ? note.kaek === parcel.kaek : note.kaek === null && note.lat === latlng?.lat && note.lng === latlng?.lng,
    ),
  );
  const place = $derived(
    parcel ? { kaek: parcel.kaek, lat: null, lng: null } : latlng ? { kaek: null, lat: latlng.lat, lng: latlng.lng } : null,
  );

  let draft = $state("");
  let pending = $state.raw<PreparedPhoto[]>([]);
  let editing = $state.raw<Note | null>(null);
  let editText = $state("");
  let viewing = $state.raw<PhotoSet | null>(null);
  let viewingIndex = $state(0);
  let notesList = $state<HTMLUListElement>();
  let dialog: HTMLDialogElement;
  let leaving: Animation | null = null;
  let threadShown = false;

  const shown = $derived(editing && !notes.some((note) => note.id === editing?.id) ? [...notes, editing] : notes);

  $effect(() => {
    if (parcel) return;
    if (shown.length) threadShown = true;
    else if (threadShown) close();
  });

  $effect(() => {
    notesState.unsaved = draft.trim() !== "" || pending.length > 0 || (editing !== null && editText !== editing.text);
    return () => (notesState.unsaved = false);
  });

  onDestroy(() => leaving?.cancel());

  function close(velocity = 0) {
    if (!MOBILE.matches) return onclose();
    if (leaving) return;
    leaving = slideOut(dialog, velocity);
    leaving.finished.then(onclose, () => {});
  }

  function dismiss(velocity = 0) {
    if (!notesState.unsaved) close(velocity);
  }

  function view(photos: PhotoSet, index: number) {
    viewing = photos;
    viewingIndex = index;
  }

  async function added() {
    await tick();
    notesList?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
</script>

<dialog
  bind:this={dialog}
  tabindex="-1"
  {@attach modal(dismiss)}
  {@attach (node) => node.focus()}
  {@attach bottomSheet({ peek: () => 0, isOpen: () => true, setOpen: (open, velocity) => open || dismiss(velocity) })}
  aria-label={parcel ? `ΚΑΕΚ ${parcel.kaek}` : "Notes"}
>
  <div class="grip"></div>
  <button type="button" class="btn btn-quiet close" aria-label="Close" onclick={() => close()}><Icon path={CLOSE} size={18} /></button>
  <div class="popup card" class:pin={!parcel} {@attach scrollWhenFull}>
    {#if parcel}
      <ParcelDetails {parcel} {latlng} {streets} />
    {/if}

    {#if shown.length}
      <ul class="notes" bind:this={notesList} {@attach scrollWhenFull}>
        {#each shown as note (note.id)}
          <NoteItem {note} bind:editing bind:editText onview={view} />
        {/each}
      </ul>
    {/if}

    {#if place}
      <NoteComposer
        {place}
        label={parcel || shown.length ? "Add a note" : "Add note here"}
        bind:draft
        bind:pending
        onview={view}
        onadded={added}
      />
    {/if}
  </div>
  {#if viewing}
    <PhotoLightbox photos={viewing} bind:index={viewingIndex} onclose={() => (viewing = null)} />
  {/if}
</dialog>

<style>
  dialog {
    width: min(360px, calc(100% - 32px));
    max-width: none;
    max-height: none;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    overflow: visible;
    outline: none;
  }
  dialog::backdrop {
    background: rgba(20, 23, 26, 0.35);
  }
  .popup {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-height: calc(var(--visible-height, 100dvh) - 32px);
    padding: 8px 14px 14px;
    overflow: hidden;
    overscroll-behavior: contain;
    scroll-padding-bottom: 54px;
    font-size: 13px;
    line-height: 1.45;
  }
  .popup :global(p) {
    margin: 0;
  }
  .pin {
    padding-top: 40px;
  }
  .close {
    position: absolute;
    z-index: 1;
    top: 6px;
    right: 6px;
    width: 32px;
    min-height: 32px;
    padding: 0;
  }
  .grip {
    display: none;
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
    overflow: hidden;
    overscroll-behavior: contain;
    list-style: none;
  }
  @media (max-width: 639px) {
    dialog {
      width: 100%;
      margin-bottom: 0;
      transition: transform 0.2s ease;
      animation: slide-up 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
      touch-action: none;
    }
    dialog::backdrop {
      opacity: var(--sheet-open, 1);
      transition-property: opacity;
      transition-duration: inherit;
      transition-timing-function: inherit;
    }
    .popup {
      border-bottom: 0;
      border-radius: 16px 16px 0 0;
    }
    .popup:not(.pin) {
      padding-top: 16px;
    }
    .pin {
      padding-top: 44px;
    }
    .close {
      top: 4px;
      right: 4px;
      width: 40px;
      min-height: 40px;
    }
    .grip {
      position: absolute;
      z-index: 1;
      top: 0;
      right: 0;
      left: 0;
      display: block;
      height: 16px;
    }
    .grip::before {
      content: "";
      position: absolute;
      top: 8px;
      left: 50%;
      width: 36px;
      height: 4px;
      margin-left: -18px;
      border-radius: 2px;
      background: var(--border);
    }
  }
  @keyframes slide-up {
    from {
      transform: translateY(100%);
    }
  }
</style>
