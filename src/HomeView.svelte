<script lang="ts">
  import { createMap, notesState } from "./notes.svelte";

  let creating = $state(false);
  let createError = $state("");

  async function create() {
    creating = true;
    const outcome = await createMap();
    creating = false;
    createError = outcome.ok ? "" : outcome.error;
  }
</script>

<main class="home">
  <div class="card">
    {#if notesState.mapId}
      <h1>No map at this link</h1>
      <p>The map may have been deleted, or the link may be incomplete.</p>
      <p class="muted">Check the link with the person who shared it.</p>
    {:else}
      <p>Each generated map gets its own unique link.</p>
      <p><strong>Be careful:</strong> anyone with the link can view and edit the map.</p>
      {#if createError}<p class="form-error" role="alert">{createError}</p>{/if}
      <button type="button" class="btn btn-primary" disabled={creating} onclick={create}>
        {creating ? "Creating…" : "Create a map"}
      </button>
    {/if}
  </div>
</main>

<style>
  .home {
    display: grid;
    place-items: center;
    height: 100%;
    padding: 24px;
    background-color: var(--surface-subtle);
    background-image:
      linear-gradient(var(--border) 1px, transparent 1px),
      linear-gradient(90deg, var(--border) 1px, transparent 1px);
    background-size: 32px 32px;
  }
  .card {
    max-width: 420px;
    padding: 28px;
  }
  h1 {
    margin: 0 0 12px;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  p {
    margin: 0 0 8px;
    line-height: 1.5;
  }
  .muted {
    margin: 0;
    color: var(--text-muted);
    font-size: 13px;
  }
  .btn {
    margin-top: 20px;
  }
</style>
