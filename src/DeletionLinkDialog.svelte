<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { deletionLink, notesState } from "./notes.svelte";
  import { copyText } from "./storage";

  let { token, ondone }: { token: string; ondone: () => void } = $props();

  const link = $derived(deletionLink(notesState.mapId!, token));
  let copied = $state(false);

  async function copy() {
    copied = await copyText(link);
  }
</script>

<Dialog title="Save your deletion link" onsubmit={ondone}>
  <p>
    This link is the only way to delete this map, and anyone who opens it can delete the map. Keep it private, for example in a
    password manager. It is shown here only once. To work on the map with others, share this page's link instead.
  </p>
  <div class="token">
    <input class="field mono" value={link} readonly aria-label="Deletion link" onfocus={(event) => event.currentTarget.select()} />
    <button type="button" class="btn" onclick={copy}>{copied ? "Copied" : "Copy"}</button>
  </div>
  <div class="row">
    <button type="submit" class="btn btn-primary">I've saved it</button>
  </div>
</Dialog>

<style>
  .token {
    display: flex;
    gap: 8px;
  }
  .token input {
    min-width: 0;
    font-size: 12px;
  }
</style>
