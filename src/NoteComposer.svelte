<script lang="ts">
  import { PHOTOS_PER_NOTE } from "../shared/protocol";
  import Icon from "./Icon.svelte";
  import { CAMERA, IMAGE } from "./icons";
  import { saveNote } from "./notes.svelte";
  import Photo from "./Photo.svelte";
  import { preparePhoto } from "./photo";
  import { visitorId } from "./visitor";

  interface Props {
    place: { kaek: string; lat: null; lng: null } | { kaek: null; lat: number; lng: number };
    draft: string;
    pending: Blob[];
    onview: (photos: string[], index: number) => void;
    onadded: () => void;
  }

  let { place, draft = $bindable(), pending = $bindable(), onview, onadded }: Props = $props();

  let pendingUrls = $state.raw<string[]>([]);
  let adding = $state(false);
  let error = $state("");

  const label = $derived(place.kaek ? "Add a note" : "Add note here");

  $effect(() => {
    const urls = pending.map((blob) => URL.createObjectURL(blob));
    pendingUrls = urls;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  });

  async function pickPhotos(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    input.value = "";
    error = "";
    try {
      for (const file of files) {
        if (pending.length >= PHOTOS_PER_NOTE) {
          error = `A note holds up to ${PHOTOS_PER_NOTE} photos.`;
          break;
        }
        pending = [...pending, await preparePhoto(file)];
      }
    } catch (failure) {
      error = failure instanceof Error ? failure.message : String(failure);
    }
  }

  async function add() {
    adding = true;
    const outcome = await saveNote({ id: crypto.randomUUID(), ...place, text: draft.trim(), visitor: visitorId }, pending);
    adding = false;
    error = outcome.ok || outcome.current ? "" : outcome.error;
    if (!outcome.ok) return;
    draft = "";
    pending = [];
    onadded();
  }
</script>

{#snippet photoPicker(label: string, icon: string, capture?: "environment")}
  <label class="btn btn-quiet picker" class:take={capture} title={label}>
    <Icon path={icon} />
    <input
      type="file"
      accept="image/*"
      multiple={!capture}
      {capture}
      aria-label={label}
      disabled={pending.length >= PHOTOS_PER_NOTE}
      onchange={pickPhotos}
    />
  </label>
{/snippet}

<div class="composer">
  {#if pending.length}
    <div class="photo-strip">
      {#each pendingUrls as src, index (src)}
        <Photo {src} onopen={() => onview(pendingUrls, index)} onremove={() => (pending = pending.filter((_, each) => each !== index))} />
      {/each}
    </div>
  {/if}
  <textarea class="field" bind:value={draft} rows="3" placeholder={label} aria-label={label}></textarea>
  <div class="row">
    {@render photoPicker("Attach photos", IMAGE)}
    {@render photoPicker("Take a photo", CAMERA, "environment")}
    <button type="button" class="btn btn-primary add" onclick={add} disabled={adding || (!draft.trim() && !pending.length)}>
      {adding ? "Adding…" : "Add note"}
    </button>
  </div>
  {#if error}
    <p class="notice" role="alert">{error}</p>
  {/if}
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    margin-top: 8px;
  }
  .picker {
    position: relative;
  }
  .picker:has(input:disabled) {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .picker:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .picker input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .take {
    display: none;
  }
  .add {
    margin-left: auto;
  }
  .notice {
    margin-top: 8px;
  }
  @media (max-width: 639px) {
    .take {
      display: inline-flex;
    }
  }
</style>
