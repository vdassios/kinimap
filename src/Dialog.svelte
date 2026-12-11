<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    onsubmit,
    oncancel,
    children,
  }: { title: string; onsubmit: () => void; oncancel?: () => void; children: Snippet } = $props();

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onsubmit();
  }

  function cancel(event: Event) {
    event.preventDefault();
    oncancel?.();
  }

  function closeOutsideCard(event: MouseEvent & { currentTarget: HTMLDialogElement }) {
    if (event.target === event.currentTarget) oncancel?.();
  }

  function reopen(event: Event & { currentTarget: HTMLDialogElement }) {
    if (event.currentTarget.isConnected) event.currentTarget.showModal();
  }
</script>

<dialog {@attach (dialog) => dialog.showModal()} oncancel={cancel} onclick={closeOutsideCard} onclose={reopen}>
  <form class="card" onsubmit={submit}>
    <h1>{title}</h1>
    {@render children()}
  </form>
</dialog>

<style>
  dialog {
    width: min(380px, calc(100% - 48px));
    max-width: none;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    overflow: visible;
  }
  dialog::backdrop {
    background: rgba(20, 23, 26, 0.35);
  }
  form {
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
