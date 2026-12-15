<script lang="ts">
  import { PHOTOS_PER_NOTE } from "../shared/protocol";
  import Icon from "./Icon.svelte";
  import { CAMERA, IMAGE } from "./icons";
  import { saveNote } from "./notes.svelte";
  import Photo from "./Photo.svelte";
  import { preparePhoto, type PhotoSet, type PreparedPhoto } from "./photo";
  import { visitorId } from "./visitor";

  interface Props {
    place: { kaek: string; lat: null; lng: null } | { kaek: null; lat: number; lng: number };
    label: string;
    draft: string;
    pending: PreparedPhoto[];
    onview: (photos: PhotoSet, index: number) => void;
    onadded: () => void;
  }

  let { place, label, draft = $bindable(), pending = $bindable(), onview, onadded }: Props = $props();

  let pendingUrls = $state.raw<{ photos: string[]; thumbs: string[] }>({ photos: [], thumbs: [] });
  let preparing = $state(false);
  let adding = $state(false);
  let error = $state("");

  $effect(() => {
    const urls = {
      photos: pending.map(({ photo }) => URL.createObjectURL(photo)),
      thumbs: pending.map(({ thumb }) => URL.createObjectURL(thumb)),
    };
    pendingUrls = urls;
    return () => [...urls.photos, ...urls.thumbs].forEach((url) => URL.revokeObjectURL(url));
  });

  async function pickPhotos(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    input.value = "";
    error = "";
    preparing = true;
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
    } finally {
      preparing = false;
    }
  }

  async function add() {
    adding = true;
    const outcome = await saveNote({ id: crypto.randomUUID(), ...place, text: draft.trim(), visitor: visitorId }, pending);
    adding = false;
    if (!outcome.ok) {
      error = outcome.current ? "Couldn't add the note. Add it again." : outcome.error;
      return;
    }
    error = "";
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
      disabled={preparing || adding || pending.length >= PHOTOS_PER_NOTE}
      onchange={pickPhotos}
    />
  </label>
{/snippet}

<div class="composer">
  {#if pending.length}
    <div class="photo-strip">
      {#each pendingUrls.thumbs as src, index (src)}
        <Photo
          {src}
          onopen={() => onview({ count: pendingUrls.photos.length, url: (each) => pendingUrls.photos[each] }, index)}
          onremove={() => (pending = pending.filter((_, each) => each !== index))}
        />
      {/each}
    </div>
  {/if}
  <textarea class="field" bind:value={draft} rows="2" placeholder={label} aria-label={label}></textarea>
  <div class="row">
    {@render photoPicker("Attach photos", IMAGE)}
    {@render photoPicker("Take a photo", CAMERA, "environment")}
    <button type="button" class="btn btn-primary add" onclick={add} disabled={preparing || adding || (!draft.trim() && !pending.length)}>
      {adding ? "Adding…" : preparing ? "Preparing photos…" : "Add note"}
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
    min-width: 32px;
    min-height: 32px;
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
    .row .btn {
      min-width: 40px;
      min-height: 40px;
      margin-block: -4px;
    }
  }
</style>
