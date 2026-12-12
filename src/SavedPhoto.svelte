<script lang="ts">
  import Photo from "./Photo.svelte";
  import { loadPhoto } from "./photoCache";

  let { noteId, index, onopen }: { noteId: string; index: number; onopen: () => void } = $props();

  let photo = $derived(loadPhoto(noteId, index, "thumb"));
</script>

{#await photo}
  <span class="slot"></span>
{:then src}
  <Photo {src} {onopen} />
{:catch}
  <span class="slot">
    Couldn't load
    <button type="button" class="btn btn-quiet" onclick={() => (photo = loadPhoto(noteId, index, "thumb"))}>Retry</button>
  </span>
{/await}

<style>
  .slot {
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    gap: 2px;
    width: 88px;
    height: 88px;
    border-radius: var(--radius-control);
    background: var(--surface-subtle);
    color: var(--text-muted);
    font-size: 11px;
    text-align: center;
  }
</style>
