<script lang="ts">
  import Dialog from "./Dialog.svelte";

  let { token, ondone }: { token: string; ondone: () => void } = $props();

  let copied = $state(false);

  async function copy() {
    await navigator.clipboard.writeText(token);
    copied = true;
  }
</script>

<Dialog title="Save your deletion token" onsubmit={ondone}>
  <p>
    This token is the only way to delete this map. Save it somewhere safe, such as a password manager. It is shown here only once.
    To work on the map with others, share this page's link.
  </p>
  <div class="token">
    <input class="field mono" value={token} readonly aria-label="Deletion token" onfocus={(event) => event.currentTarget.select()} />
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
