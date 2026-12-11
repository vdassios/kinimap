<script lang="ts">
  import Icon from "./Icon.svelte";

  let { find, onclear }: { find: (query: string) => Promise<string>; onclear: () => void } = $props();

  let query = $state("");
  let searching = $state(false);
  let message = $state("");

  async function search(event: SubmitEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    searching = true;
    message = "";
    try {
      message = await find(query.trim());
    } catch {
      message = "Search failed. Try again.";
    }
    searching = false;
  }

  function clear() {
    query = "";
    message = "";
    onclear();
  }
</script>

<form class="search" role="search" onsubmit={search}>
  <div class="search-bar card">
    <span class="search-icon"><Icon path="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm9 3-4.35-4.35" /></span>
    <input type="search" bind:value={query} placeholder="Address or KAEK" aria-label="Address or KAEK" enterkeyhint="search" />
    {#if searching}
      <span class="spinner" role="status" aria-label="Searching"></span>
    {:else if query}
      <button type="button" class="clear" aria-label="Clear search" onclick={clear}><Icon path="M18 6 6 18M6 6l12 12" size={14} /></button>
    {/if}
  </div>
  {#if message}<p class="search-message card" role="status">{message}</p>{/if}
</form>

<style>
  .search {
    position: absolute;
    top: 12px;
    left: 12px;
    z-index: 1000;
    width: min(340px, calc(100vw - 88px));
  }
  .search-bar {
    display: flex;
    align-items: center;
    height: 42px;
    padding: 0 6px 0 12px;
  }
  .search-bar:focus-within {
    border-color: var(--accent);
    box-shadow:
      0 0 0 3px rgba(37, 99, 235, 0.2),
      var(--shadow);
  }
  .search-icon {
    display: flex;
    color: var(--text-muted);
  }
  input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0 8px;
    border: 0;
    background: transparent;
    font-size: 14px;
    outline: none;
  }
  input::placeholder {
    color: var(--text-muted);
  }
  input::-webkit-search-cancel-button {
    appearance: none;
  }
  .clear {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--text-muted);
    cursor: pointer;
  }
  .clear:hover {
    background: var(--surface-subtle);
    color: var(--text);
  }
  .spinner {
    width: 16px;
    height: 16px;
    margin: 0 7px;
    border: 2px solid var(--border);
    border-top-color: var(--text);
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (max-width: 639px) {
    .search {
      width: calc(100vw - 140px);
    }
  }
  .search-message {
    display: inline-block;
    margin: 6px 0 0;
    padding: 5px 10px;
    border-radius: 999px;
    font-size: 12.5px;
  }
</style>
