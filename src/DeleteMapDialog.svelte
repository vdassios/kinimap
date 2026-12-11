<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { deleteMap } from "./notes.svelte";

  let { token, oncancel }: { token: string; oncancel: () => void } = $props();

  let deleting = $state(false);

  async function submit() {
    deleting = true;
    await deleteMap(token);
    deleting = false;
  }
</script>

<Dialog title="Delete this map?" onsubmit={submit}>
  <p>This deletes the map with all its notes and verdicts, for everyone, and can't be undone.</p>
  <div class="row">
    <button type="button" class="btn btn-quiet" onclick={oncancel} {@attach (node) => node.focus()}>Cancel</button>
    <button type="submit" class="btn btn-danger" disabled={deleting}>
      {deleting ? "Deleting…" : "Delete map"}
    </button>
  </div>
</Dialog>
