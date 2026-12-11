<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { deleteMap } from "./notes.svelte";

  let { oncancel }: { oncancel: () => void } = $props();

  let token = $state("");
  let deleting = $state(false);

  async function submit() {
    deleting = true;
    await deleteMap(token.trim());
    deleting = false;
  }
</script>

<Dialog title="Delete this map?" onsubmit={submit}>
  <p>This deletes the map with all its notes and verdicts, for everyone, and can't be undone. Enter the deletion token you saved when you created the map.</p>
  <input class="field mono" bind:value={token} autocomplete="off" aria-label="Deletion token" {@attach (node) => node.focus()} />
  <div class="row">
    <button type="button" class="btn btn-quiet" onclick={oncancel}>Cancel</button>
    <button type="submit" class="btn btn-danger" disabled={!token.trim() || deleting}>
      {deleting ? "Deleting…" : "Delete map"}
    </button>
  </div>
</Dialog>
