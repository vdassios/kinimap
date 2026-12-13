<script lang="ts">
  import Icon from "./Icon.svelte";
  import { CHEVRON_LEFT, CHEVRON_RIGHT, CLOSE } from "./icons";
  import type { PhotoSet } from "./photo";

  let { photos, index = $bindable(), onclose }: { photos: PhotoSet; index: number; onclose: () => void } = $props();

  const wrap = (at: number) => (at + photos.count) % photos.count;
  let failed = $state(false);

  function step(by: number) {
    failed = false;
    index = wrap(index + by);
  }

  $effect(() => {
    if (photos.count < 2) return;
    new Image().src = photos.url(wrap(index - 1));
    new Image().src = photos.url(wrap(index + 1));
  });

  function onkeydown(event: KeyboardEvent) {
    event.stopPropagation();
    if (photos.count < 2) return;
    if (event.key === "ArrowLeft") step(-1);
    if (event.key === "ArrowRight") step(1);
  }

  function closeOutsidePhoto(event: MouseEvent & { currentTarget: HTMLDialogElement }) {
    if (event.target === event.currentTarget) event.currentTarget.close();
  }
</script>

<dialog {@attach (dialog) => dialog.showModal()} {onkeydown} onclick={closeOutsidePhoto} {onclose}>
  {#if failed}
    <p>Couldn't load this photo.</p>
  {:else}
    <img src={photos.url(index)} alt="Photo {index + 1} of {photos.count}" onerror={() => (failed = true)} />
  {/if}
  <form method="dialog">
    <button class="close" aria-label="Close"><Icon path={CLOSE} size={20} /></button>
  </form>
  {#if photos.count > 1}
    <button type="button" class="prev" aria-label="Previous photo" onclick={() => step(-1)}><Icon path={CHEVRON_LEFT} size={20} /></button>
    <button type="button" class="next" aria-label="Next photo" onclick={() => step(1)}><Icon path={CHEVRON_RIGHT} size={20} /></button>
  {/if}
</dialog>

<style>
  dialog {
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 16px 56px;
    border: 0;
    background: transparent;
  }
  dialog[open] {
    display: grid;
    place-items: center;
  }
  dialog::backdrop {
    background: rgba(20, 23, 26, 0.9);
  }
  img {
    max-width: 100%;
    max-height: calc(100dvh - 32px);
    border-radius: var(--radius-control);
  }
  p {
    color: #ffffff;
  }
  form {
    display: contents;
  }
  button {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.15);
    color: #ffffff;
    cursor: pointer;
  }
  button:hover {
    background: rgba(255, 255, 255, 0.3);
  }
  .close {
    top: 12px;
    right: 12px;
  }
  .prev,
  .next {
    top: calc(50% - 20px);
  }
  .prev {
    left: 8px;
  }
  .next {
    right: 8px;
  }
</style>
