<script lang="ts">
  import { photoUrl } from "./notes.svelte";
  import Photo from "./Photo.svelte";

  let { noteId, index, onopen }: { noteId: string; index: number; onopen: () => void } = $props();

  let failed = $state(false);
</script>

{#if failed}
  <span class="slot">
    Couldn't load
    <button type="button" class="btn btn-quiet" onclick={() => (failed = false)}>Retry</button>
  </span>
{:else}
  <Photo src={photoUrl(noteId, index, "thumb")} {onopen} onerror={() => (failed = true)} />
{/if}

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
