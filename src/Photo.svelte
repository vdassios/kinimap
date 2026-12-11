<script lang="ts">
  import Icon from "./Icon.svelte";

  let { blob, onremove }: { blob: Blob; onremove?: () => void } = $props();

  const url = $derived(URL.createObjectURL(blob));

  $effect(() => {
    const shown = url;
    return () => URL.revokeObjectURL(shown);
  });
</script>

<span class="photo">
  <a href={url} target="_blank" rel="noopener" title="Open the photo full size">
    <img src={url} alt="Attached to the note" />
  </a>
  {#if onremove}
    <button type="button" class="remove" aria-label="Remove photo" onclick={onremove}>
      <Icon path="M18 6 6 18M6 6l12 12" size={12} stroke={2.5} />
    </button>
  {/if}
</span>

<style>
  .photo {
    position: relative;
    flex-shrink: 0;
  }
  a {
    display: block;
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
