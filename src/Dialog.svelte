<script lang="ts">
  import type { Snippet } from "svelte";

  let { title, onsubmit, children }: { title: string; onsubmit: () => void; children: Snippet } = $props();

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onsubmit();
  }
</script>

<div class="backdrop">
  <form class="card" onsubmit={submit}>
    <h1>{title}</h1>
    {@render children()}
  </form>
</div>

<style>
  .backdrop {
    position: absolute;
    inset: 0;
    z-index: 1001;
    display: grid;
    place-items: center;
    padding: 24px;
    background: rgba(20, 23, 26, 0.35);
  }
  form {
    width: min(380px, 100%);
    padding: 24px;
  }
  h1 {
    margin: 0 0 6px;
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  form :global(p) {
    margin: 0 0 16px;
    color: var(--text-muted);
    font-size: 13px;
    line-height: 1.5;
  }
  form :global(.row) {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 16px;
  }
</style>
