<script lang="ts" module>
  import * as L from "leaflet";
  import type { Parcel } from "../shared/parcel";
  import { PHOTOS_PER_NOTE, VERDICTS, type Verdict } from "../shared/protocol";

  function ktimatologioLink({ lat, lng }: { lat: number; lng: number }) {
    const { x, y } = L.CRS.EPSG3857.project(L.latLng(lat, lng));
    return `https://maps.ktimatologio.gr/?locale=el#widget_6=center:${x.toFixed(2)}%2C${y.toFixed(2)}%2C102100,level:20`;
  }

  function streetViewLink({ lat, lng }: { lat: number; lng: number }) {
    return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
  }

  const VERDICT_ICONS: Record<Verdict, string> = {
    yes: "M20 6 9 17l-5-5",
    maybe: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.6-2.4 2.3-2.4 2.3M12 16.5h.01",
    no: "M18 6 6 18M6 6l12 12",
  };

  const IMAGE_ICON =
    "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM21 15l-3.09-3.09a2 2 0 0 0-2.82 0L6 21";
  const CAMERA_ICON =
    "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3ZM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z";
</script>

<script lang="ts">
  import { tick } from "svelte";
  import Icon from "./Icon.svelte";
  import {
    deleteNote,
    notesState,
    saveNote,
    saveVerdict,
    verdictOf,
    type Note,
    type Outcome,
  } from "./notes.svelte";
  import Photo from "./Photo.svelte";
  import { preparePhoto } from "./photo";
  import { loadPhoto } from "./photoCache";
  import PhotoLightbox from "./PhotoLightbox.svelte";
  import SavedPhoto from "./SavedPhoto.svelte";
  import { copyText } from "./storage";
  import { VERDICT_BUTTON_COLOURS } from "./theme";
  import { colourOf, visitorId } from "./visitor";

  interface Props {
    parcel?: Parcel;
    latlng?: { lat: number; lng: number };
    markerId?: string;
    onclose: () => void;
  }

  let { parcel, latlng, markerId, onclose }: Props = $props();

  const notes = $derived(
    notesState.notes.filter((note) => (parcel ? note.kaek === parcel.kaek : note.id === markerId)),
  );
  const place = $derived(
    parcel
      ? { kaek: parcel.kaek, lat: null, lng: null }
      : latlng
        ? { kaek: null, lat: latlng.lat, lng: latlng.lng }
        : null,
  );

  let draft = $state("");
  let pending = $state.raw<Blob[]>([]);
  let pendingUrls = $state.raw<string[]>([]);
  let viewing = $state.raw<(string | Promise<string>)[] | null>(null);
  let viewingIndex = $state(0);
  let adding = $state(false);
  let editing = $state.raw<Note | null>(null);
  let editingSeq = $state(0);
  let editText = $state("");
  let staleDeleteId = $state<string | null>(null);
  let confirmDeleteId = $state<string | null>(null);
  let deletingId = $state<string | null>(null);
  let copied = $state(false);
  let error = $state("");
  let notesList = $state<HTMLUListElement>();

  const live = $derived(notes.find((note) => note.id === editing?.id));
  const shown = $derived(editing && !live ? [...notes, editing] : notes);

  $effect(() => {
    if (markerId && shown.length === 0) onclose();
  });

  $effect(() => {
    const urls = pending.map((blob) => URL.createObjectURL(blob));
    pendingUrls = urls;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  });

  $effect(() => {
    notesState.unsaved = draft.trim() !== "" || pending.length > 0 || (editing !== null && editText !== editing.text);
    return () => (notesState.unsaved = false);
  });

  function view(photos: (string | Promise<string>)[], index: number) {
    viewing = photos;
    viewingIndex = index;
  }

  const viewNotePhotos = (note: Note, index: number) =>
    view(
      Array.from({ length: note.photos }, (_, each) => loadPhoto(note.id, each)),
      index,
    );

  async function copyKaek(kaek: string) {
    if (!(await copyText(kaek))) return;
    copied = true;
    setTimeout(() => (copied = false), 1500);
  }

  async function pickPhotos(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    input.value = "";
    error = "";
    try {
      for (const file of files) {
        if (pending.length >= PHOTOS_PER_NOTE) {
          error = `A note holds up to ${PHOTOS_PER_NOTE} photos.`;
          break;
        }
        pending = [...pending, await preparePhoto(file)];
      }
    } catch (failure) {
      error = failure instanceof Error ? failure.message : String(failure);
    }
  }

  function show(outcome: Outcome) {
    error = outcome.ok || outcome.current ? "" : outcome.error;
  }

  async function add() {
    if (!place || (!draft.trim() && !pending.length)) return;
    adding = true;
    const note = { id: crypto.randomUUID(), ...place, text: draft.trim(), visitor: visitorId };
    const outcome = await saveNote(note, pending);
    adding = false;
    show(outcome);
    if (!outcome.ok) return;
    draft = "";
    pending = [];
    if (!parcel) return onclose();
    await tick();
    notesList?.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function startEdit(note: Note) {
    confirmDeleteId = null;
    editing = note;
    editingSeq = note.seq;
    editText = note.text;
  }

  async function saveEdit() {
    if (!editing || (!editText.trim() && !editing.photos)) return;
    const outcome = await saveNote({ ...editing, text: editText.trim(), visitor: visitorId, seq: editingSeq });
    show(outcome);
    if (outcome.ok) editing = null;
    else if (outcome.current) editingSeq = outcome.current.seq;
  }

  async function remove(note: Note) {
    deletingId = note.id;
    const outcome = await deleteNote(note);
    deletingId = null;
    confirmDeleteId = null;
    show(outcome);
    staleDeleteId = !outcome.ok && outcome.current?.deleted_at === null ? note.id : null;
  }

  async function chooseVerdict(kaek: string, verdict: Verdict | null) {
    show(await saveVerdict(kaek, verdict));
  }

  function cancelDeleteOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || confirmDeleteId === null) return;
    event.stopPropagation();
    confirmDeleteId = null;
  }

  function externalLinks(parcel: Parcel) {
    return [
      {
        label: "Κτηματολόγιο",
        href: ktimatologioLink,
        title: "Opens the Ktimatologio map on this parcel and copies its KAEK",
        onclick: () => copyKaek(parcel.kaek),
      },
      { label: "Street View", href: streetViewLink, title: "Opens Google Street View at the panorama nearest this parcel" },
    ];
  }

  function formatTime(time: number) {
    return new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  }
</script>

{#snippet details(parcel: Parcel)}
  <header>
    <span class="eyebrow">ΚΑΕΚ</span>
    <div class="title">
      <button type="button" class="kaek mono" onclick={() => copyKaek(parcel.kaek)} aria-label="Copy KAEK {parcel.kaek}">
        {parcel.kaek}
        {#if copied}
          <span class="copied"><Icon path="M20 6 9 17l-5-5" size={13} stroke={2.25} /> Copied</span>
        {:else}
          <span class="copy"><Icon path="M8 8h12v12H8zM16 8V4H4v12h4" size={13} stroke={2.25} /></span>
        {/if}
      </button>
      <div class="links">
        {#each externalLinks(parcel) as link (link.label)}
          <a
            class="pill"
            href={latlng && link.href(latlng)}
            target="_blank"
            rel="noopener noreferrer"
            title={link.title}
            onclick={link.onclick}>{link.label} ↗</a
          >
        {/each}
      </div>
    </div>
  </header>

  <dl class="metrics">
    <div>
      <dt>Έκταση</dt>
      <dd class="mono">{parcel.area_m2} m²</dd>
    </div>
    <div>
      <dt>Περίμετρος</dt>
      <dd class="mono">{parcel.perimeter_m} m</dd>
    </div>
    <div class="wide">
      <dt>Κύρια χρήση</dt>
      <dd>{parcel.use} · {parcel.use_code} · {parcel.percentage}%</dd>
    </div>
    <div class="wide">
      <dt>Ιδιοκτησίες</dt>
      <dd>Κάθετες: {parcel.prop_vert} · Οριζόντιες: {parcel.prop_hor}</dd>
    </div>
  </dl>

  <section class="neighbours">
    <h3>Γειτονικές χρήσεις ({parcel.neighbour_count})</h3>
    {#if parcel.neighbour_uses.length}
      <ul class="chips">
        {#each parcel.neighbour_uses as use (use)}<li>{use}</li>{/each}
      </ul>
    {/if}
    {#if parcel.no_use_neighbour_count > 0}
      <p class="hint">
        {parcel.no_use_neighbour_count === 1 ? "1 neighbour has" : `${parcel.no_use_neighbour_count} neighbours have`} no recorded
        use, so this parcel starts as MAYBE.
      </p>
    {/if}
  </section>
{/snippet}

{#snippet verdictButtons(parcel: Parcel)}
  {@const current = verdictOf(parcel)}
  <div class="verdicts" role="group" aria-label="Verdict">
    {#each VERDICTS as verdict (verdict)}
      <button
        type="button"
        aria-pressed={current === verdict}
        style:--colour={VERDICT_BUTTON_COLOURS[verdict]}
        onclick={() => chooseVerdict(parcel.kaek, current === verdict ? null : verdict)}
        ><Icon path={VERDICT_ICONS[verdict]} size={14} stroke={2.25} />{verdict.toUpperCase()}</button
      >
    {/each}
  </div>
{/snippet}

{#snippet noteView(note: Note)}
  {#if note.id === staleDeleteId}
    <p class="notice">Someone else changed this note, so it was not deleted. Delete again if you still want to.</p>
  {/if}
  {#if note.text}
    <p class="text">{note.text}</p>
  {/if}
  {#if confirmDeleteId === note.id}
    <div class="confirm">
      <span>Delete this note?</span>
      <button type="button" class="btn btn-danger" disabled={deletingId === note.id} onclick={() => remove(note)}>
        {deletingId === note.id ? "Deleting…" : "Delete"}
      </button>
      <button
        type="button"
        class="btn btn-quiet"
        disabled={deletingId === note.id}
        onclick={() => (confirmDeleteId = null)}
        {@attach (node) => node.focus()}>Cancel</button
      >
    </div>
  {:else}
    <div class="meta">
      {#if notesState.names[note.visitor]}
        <span class="author">{notesState.names[note.visitor]} ·</span>
      {/if}
      <time>{formatTime(note.updated_at)}</time>
      <span class="actions">
        <button type="button" class="btn btn-quiet" onclick={() => startEdit(note)}>Edit</button>
        <button type="button" class="btn btn-quiet" onclick={() => (confirmDeleteId = note.id)}>Delete</button>
      </span>
    </div>
  {/if}
{/snippet}

{#snippet noteEditor(base: Note)}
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
    <button type="button" class="btn btn-quiet" onclick={() => (editing = null)}>Cancel</button>
    {#if live}
      <button type="button" class="btn btn-primary" onclick={saveEdit} disabled={!editText.trim() && !base.photos}>Save</button>
    {/if}
  </div>
{/snippet}

{#snippet notePhotos(note: Note)}
  <div class="photos">
    {#each { length: note.photos }, index}
      <SavedPhoto noteId={note.id} {index} onopen={() => viewNotePhotos(note, index)} />
    {/each}
  </div>
{/snippet}

{#snippet photoPicker(label: string, icon: string, capture?: "environment")}
  <label class="btn btn-quiet picker" class:take={capture} title={label}>
    <Icon path={icon} />
    <input
      type="file"
      accept="image/*"
      multiple={!capture}
      {capture}
      aria-label={label}
      disabled={pending.length >= PHOTOS_PER_NOTE}
      onchange={pickPhotos}
    />
  </label>
{/snippet}

{#snippet composer()}
  <div class="composer">
    {#if pending.length}
      <div class="photos">
        {#each pendingUrls as src, index (src)}
          <Photo {src} onopen={() => view(pendingUrls, index)} onremove={() => (pending = pending.filter((_, each) => each !== index))} />
        {/each}
      </div>
    {/if}
    <textarea
      class="field"
      bind:value={draft}
      rows="3"
      placeholder={parcel ? "Add a note" : "Add note here"}
      aria-label={parcel ? "Add a note" : "Add note here"}
    ></textarea>
    <div class="row">
      {@render photoPicker("Attach photos", IMAGE_ICON)}
      {@render photoPicker("Take a photo", CAMERA_ICON, "environment")}
      <button type="button" class="btn btn-primary add" onclick={add} disabled={adding || (!draft.trim() && !pending.length)}>
        {adding ? "Adding…" : "Add note"}
      </button>
    </div>
  </div>
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="popup" onkeydown={cancelDeleteOnEscape}>
  {#if parcel}
    {@render details(parcel)}
    {@render verdictButtons(parcel)}
  {/if}

  {#if shown.length}
    <ul class="notes" bind:this={notesList}>
      {#each shown as note (note.id)}
        <li>
          <span class="dot" style:background={colourOf(note.visitor)}></span>
          {#if note.photos}
            {@render notePhotos(note)}
          {/if}
          {#if editing?.id === note.id}
            {@render noteEditor(editing)}
          {:else}
            {@render noteView(note)}
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if place}
    {@render composer()}
  {/if}

  {#if error}
    <p class="notice" role="alert">{error}</p>
  {/if}

  {#if viewing}
    <PhotoLightbox photos={viewing} bind:index={viewingIndex} onclose={() => (viewing = null)} />
  {/if}
</div>

<style>
  .popup {
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-height: var(--popup-max-height);
    padding: 16px;
    overflow-y: auto;
    overscroll-behavior: contain;
    font-size: 13px;
  }
  .popup > * {
    flex-shrink: 0;
  }
  header {
    padding-right: 28px;
  }
  .eyebrow,
  dt,
  h3 {
    display: block;
    margin: 0 0 3px;
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }
  .title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .kaek {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-left: -6px;
    padding: 2px 6px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: 0.01em;
    cursor: pointer;
  }
  .kaek:hover {
    background: var(--surface-subtle);
  }
  .copy {
    display: flex;
    color: var(--text-muted);
  }
  .copied {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: #047857;
    font-family: var(--font-ui);
    font-size: 11.5px;
    font-weight: 600;
  }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .pill {
    padding: 4px 10px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-subtle);
    color: var(--text);
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
  }
  .pill:hover {
    border-color: var(--border-strong);
  }
  .metrics {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 0;
    border-top: 1px solid var(--border);
  }
  .metrics div {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .metrics .wide {
    grid-column: 1 / -1;
  }
  dd {
    margin: 0;
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }
  .neighbours h3 {
    margin-bottom: 6px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .chips li {
    padding: 2px 9px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--surface-subtle);
    font-size: 12px;
  }
  .hint {
    margin-top: 8px;
    padding: 6px 10px;
    border-left: 3px solid #d97706;
    border-radius: 0 var(--radius-control) var(--radius-control) 0;
    background: #fdf6ec;
    color: #7c3d06;
    font-size: 12px;
  }
  .verdicts {
    display: flex;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-control);
    overflow: hidden;
  }
  .verdicts button {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 36px;
    border: 0;
    background: var(--surface);
    color: var(--colour);
    font-size: 12.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    cursor: pointer;
  }
  .verdicts button + button {
    border-left: 1px solid var(--border-strong);
  }
  .verdicts button:hover:not([aria-pressed="true"]) {
    background: var(--surface-subtle);
  }
  .verdicts button:focus-visible {
    outline-offset: -3px;
  }
  .verdicts button[aria-pressed="true"] {
    background: var(--colour);
    color: #ffffff;
  }
  .verdicts button[aria-pressed="true"]:focus-visible {
    outline-color: #ffffff;
  }
  .notes {
    display: flex;
    flex-direction: column;
    flex-shrink: 1;
    min-height: 64px;
    max-height: 260px;
    margin: 0 -12px 0 -4px;
    padding: 0 12px 0 4px;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  .notes li {
    position: relative;
    padding: 10px 0 8px 18px;
    border-top: 1px solid var(--border);
  }
  .notes li:last-child {
    border-bottom: 1px solid var(--border);
  }
  .dot {
    position: absolute;
    top: 14px;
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
    margin-left: auto;
    margin-right: -8px;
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
  .photos {
    display: flex;
    gap: 6px;
    margin-bottom: 8px;
    padding-bottom: 2px;
    overflow-x: auto;
  }
  .picker {
    position: relative;
  }
  .picker:has(input:disabled) {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .picker:focus-within {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .picker input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .take {
    display: none;
  }
  .add {
    margin-left: auto;
  }
  .notice {
    margin-bottom: 6px;
    padding: 6px 10px;
    border-left: 3px solid var(--danger);
    border-radius: 0 var(--radius-control) var(--radius-control) 0;
    background: var(--danger-subtle);
    color: var(--danger);
    font-size: 12px;
  }
  @media (max-width: 639px) {
    .take {
      display: inline-flex;
    }
    .notes {
      flex-shrink: 0;
      max-height: none;
      overflow: visible;
    }
  }
  blockquote {
    margin: 0 0 8px;
    padding: 6px 10px;
    border-left: 3px solid var(--border-strong);
    background: var(--surface-subtle);
    white-space: pre-wrap;
  }
</style>
