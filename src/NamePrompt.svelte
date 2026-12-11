<script lang="ts">
  import Dialog from "./Dialog.svelte";
  import { NAME_MAX_LENGTH } from "../shared/protocol";
  import { saveName } from "./notes.svelte";
  import { setSavedVisitorName } from "./visitor";

  let { ondone }: { ondone: () => void } = $props();

  let name = $state("");
  let saving = $state(false);
  let error = $state("");

  async function submit() {
    saving = true;
    const outcome = await saveName(name.trim());
    saving = false;
    if (!outcome.ok) {
      error = outcome.error;
      return;
    }
    setSavedVisitorName(name.trim());
    ondone();
  }
</script>

<Dialog title="What's your name?" onsubmit={submit}>
  <p>Everyone with the link sees it next to your notes.</p>
  <input
    class="field"
    bind:value={name}
    maxlength={NAME_MAX_LENGTH}
    autocomplete="given-name"
    aria-label="Your name"
    {@attach (node) => node.focus()}
  />
  {#if error}<p class="form-error" role="alert">{error}</p>{/if}
  <div class="row">
    <button type="button" class="btn btn-quiet" onclick={ondone}>Skip</button>
    <button type="submit" class="btn btn-primary" disabled={!name.trim() || saving}>
      {saving ? "Saving…" : "Continue"}
    </button>
  </div>
</Dialog>
