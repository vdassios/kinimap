<script lang="ts">
  import { deleteNote, notesState, photoUrl, saveNote, type Note, type Outcome } from "./notes.svelte";
  import type { PhotoSet } from "./photo";
  import { linkify } from "./linkify";
  import SavedPhoto from "./SavedPhoto.svelte";
  import { colourOf, visitorId } from "./visitor";

  interface Props {
    note: Note;
    editing: Note | null;
    editText: string;
    onview: (photos: PhotoSet, index: number) => void;
  }

  let { note, editing = $bindable(), editText = $bindable(), onview }: Props = $props();

  const live = $derived(notesState.notes.find((each) => each.id === note.id));
  const base = $derived(editing?.id === note.id ? editing : null);

  let editingSeq = $state(0);
  let savingEdit = $state(false);
  let confirming = $state(false);
  let deleting = $state(false);
  let staleDelete = $state(false);
  let error = $state("");

  function show(outcome: Outcome) {
    error = outcome.ok || outcome.current ? "" : outcome.error;
  }

  function viewPhotos(index: number) {
    onview({ count: note.photos, url: (each) => photoUrl(note.id, each, "full") }, index);
  }

  function startEdit() {
    confirming = false;
    editing = note;
    editingSeq = note.seq;
    editText = note.text;
  }

  async function saveEdit(base: Note) {
    savingEdit = true;
    const outcome = await saveNote({ ...base, text: editText.trim(), seq: editingSeq });
    savingEdit = false;
    show(outcome);
    if (outcome.ok) editing = null;
    else if (outcome.current) editingSeq = outcome.current.seq;
  }

  async function remove() {
    deleting = true;
    const outcome = await deleteNote(note);
    deleting = false;
    confirming = false;
    show(outcome);
    staleDelete = !outcome.ok && outcome.current?.deleted_at === null;
  }

  function cancelOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    confirming = false;
  }

  function formatTime(time: number) {
    return new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }
</script>

<li>
  <span class="dot" style:background={colourOf(note.visitor)}></span>
  {#if note.photos}
    <div class="photo-strip">
      {#each { length: note.photos }, index}
        <SavedPhoto noteId={note.id} {index} onopen={() => viewPhotos(index)} />
      {/each}
    </div>
  {/if}
  {#if base}
    {#if !live}
      <p class="notice">Someone else deleted this note. Copy your text if you need it.</p>
    {:else if live.seq !== base.seq}
      <p class="notice">
        Someone else changed this note{live.seq === editingSeq ? ". Save again to replace their version" : ""}:
      </p>
      <blockquote>{live.text}</blockquote>
    {/if}
    <textarea class="field" bind:value={editText} rows="3" aria-label="Edit note"></textarea>
    <div class="row">
      <button type="button" class="btn btn-quiet" disabled={savingEdit} onclick={() => (editing = null)}>Cancel</button>
      {#if live}
        <button
          type="button"
          class="btn btn-primary"
          onclick={() => saveEdit(base)}
          disabled={savingEdit || (!editText.trim() && !base.photos)}>{savingEdit ? "Saving…" : "Save"}</button
        >
      {/if}
    </div>
  {:else}
    {#if staleDelete}
      <p class="notice">Someone else changed this note, so it was not deleted. Delete again if you still want to.</p>
    {/if}
    {#if note.text}
      <p class="text">
        {#each linkify(note.text) as segment, index (index)}{#if segment.href}<a
              href={segment.href}
              target="_blank"
              rel="noopener noreferrer">{segment.text}</a
            >{:else}{segment.text}{/if}{/each}
      </p>
    {/if}
    {#if confirming}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="confirm" onkeydown={cancelOnEscape}>
        <span>Delete this note?</span>
        <button type="button" class="btn btn-danger" disabled={deleting} onclick={remove}>
          {deleting ? "Deleting…" : "Delete"}
        </button>
        <button
          type="button"
          class="btn btn-quiet"
          disabled={deleting}
          onclick={() => (confirming = false)}
          {@attach (node) => node.focus()}>Cancel</button
        >
      </div>
    {:else}
      <div class="meta">
        {#if notesState.names[note.visitor]}
          <span class="author">{notesState.names[note.visitor]} ·</span>
        {/if}
        <time>{formatTime(note.updated_at)}</time>
        {#if note.visitor === visitorId}
          <span class="actions">
            <button type="button" class="btn btn-quiet" onclick={startEdit}>Edit</button>
            <button type="button" class="btn btn-quiet" onclick={() => (confirming = true)}>Delete</button>
          </span>
        {/if}
      </div>
    {/if}
  {/if}
  {#if error}
    <p class="notice" role="alert">{error}</p>
  {/if}
</li>

<style>
  li {
    position: relative;
    padding: 8px 0 8px 18px;
  }
  li:not(:first-child) {
    border-top: 1px solid var(--border);
  }
  .dot {
    position: absolute;
    top: 12px;
    left: 0;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    box-shadow: 0 0 0 2px var(--surface);
  }
  .text {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .text a {
    color: var(--accent);
  }
  .meta,
  .confirm,
  .row {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 4px;
  }
  .author,
  time {
    color: var(--text-muted);
    font-size: 11.5px;
  }
  .author {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .actions {
    margin: -8px -8px -8px auto;
  }
  .actions .btn {
    min-height: 32px;
  }
  .confirm {
    padding: 4px 4px 4px 10px;
    border-radius: var(--radius-control);
    background: var(--danger-subtle);
    color: var(--danger);
    font-weight: 600;
  }
  .confirm span {
    margin-right: auto;
    white-space: nowrap;
  }
  .confirm .btn {
    min-height: 28px;
  }
  .row {
    justify-content: flex-end;
    margin-top: 8px;
  }
  .notice {
    margin: 4px 0 6px;
  }
  blockquote {
    margin: 0 0 8px;
    padding: 6px 10px;
    border-left: 3px solid var(--border-strong);
    background: var(--surface-subtle);
    white-space: pre-wrap;
  }
  @media (max-width: 639px) {
    .actions {
      margin-block: -12px -8px;
    }
    .actions .btn {
      min-height: 40px;
    }
  }
</style>
