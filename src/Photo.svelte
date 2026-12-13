<script lang="ts">
  import Icon from "./Icon.svelte";
  import { CLOSE } from "./icons";

  let { src, onopen, onremove, onerror }: { src: string; onopen: () => void; onremove?: () => void; onerror?: () => void } = $props();
</script>

<span class="photo">
  <button type="button" class="open" title="Open the photo full size" onclick={onopen}>
    <img {src} alt="Attached to the note" decoding="async" {onerror} />
  </button>
  {#if onremove}
    <button type="button" class="remove" aria-label="Remove photo" onclick={onremove}>
      <Icon path={CLOSE} size={12} stroke={2.5} />
    </button>
  {/if}
</span>

<style>
  .photo {
    position: relative;
    flex-shrink: 0;
  }
  .open {
    display: block;
    padding: 0;
    border: 0;
    background: none;
    cursor: zoom-in;
  }
  img {
    display: block;
    height: 88px;
    max-width: 160px;
    object-fit: cover;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
  }
  .remove {
    position: absolute;
    top: 4px;
    right: 4px;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(20, 23, 26, 0.75);
    color: #ffffff;
    cursor: pointer;
  }
</style>
