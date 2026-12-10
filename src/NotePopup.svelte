<script lang="ts" module>
  import { VERDICTS, type Verdict } from "./note";

  export const VERDICT_COLOURS: Record<Verdict, string> = { yes: "#22c55e", maybe: "#ffd400", no: "#ef4444" };

  export interface Parcel {
    kaek: string;
    use: string;
    use_code: string;
    percentage: number;
    area_m2: number;
    perimeter_m: number;
    prop_vert: number;
    prop_hor: number;
    neighbour_count: number;
    neighbour_uses: string[];
    no_use_neighbour_count: number;
    link: string;
  }
</script>

<script lang="ts">
  import { deleteNote, notesState, saveNote, saveVerdict, verdictOf, type Note } from "./notes.svelte";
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
  let editing = $state.raw<Note | null>(null);
  let editingSeq = $state(0);
  let editText = $state("");
  let staleDeleteId = $state<string | null>(null);

  const live = $derived(notes.find((note) => note.id === editing?.id));
  const shown = $derived(editing && !live ? [...notes, editing] : notes);

  $effect(() => {
    if (markerId && shown.length === 0) onclose();
  });

  $effect(() => {
    notesState.unsaved = draft.trim() !== "" || (editing !== null && editText !== editing.text);
    return () => (notesState.unsaved = false);
  });

  async function add() {
    if (!place || !draft.trim()) return;
    const { ok } = await saveNote({ id: crypto.randomUUID(), ...place, text: draft.trim(), visitor: visitorId });
    if (!ok) return;
    draft = "";
    if (!parcel) onclose();
  }

  function startEdit(note: Note) {
    editing = note;
    editingSeq = note.seq;
    editText = note.text;
  }

  async function saveEdit() {
    if (!editing || !editText.trim()) return;
    const { ok, current } = await saveNote({ ...editing, text: editText.trim(), visitor: visitorId, seq: editingSeq });
    if (ok) editing = null;
    else if (current) editingSeq = current.seq;
  }

  async function remove(note: Note) {
    if (!confirm("Delete this note?")) return;
    const { current } = await deleteNote(note);
    staleDeleteId = current?.deleted_at === null ? note.id : null;
  }
</script>

{#snippet row(label: string, value: string | number)}
  <tr><th>{label}</th><td>{value}</td></tr>
{/snippet}

{#snippet details(parcel: Parcel)}
  <table>
    <tbody>
      {@render row("ΚΑΕΚ", parcel.kaek)}
      {@render row("ΚΥΡΙΑ ΧΡΗΣΗ", `${parcel.use} (${parcel.use_code})`)}
      {@render row("Ποσοστό", `${parcel.percentage}%`)}
      {@render row("ΕΚΤΑΣΗ m²", parcel.area_m2)}
      {@render row("Περίμετρος m", parcel.perimeter_m)}
      {@render row("Κάθετες ιδιοκτησίες", parcel.prop_vert)}
      {@render row("Οριζόντιες ιδιοκτησίες", parcel.prop_hor)}
      {@render row(`Γειτονικές χρήσεις (${parcel.neighbour_count})`, parcel.neighbour_uses.join(", "))}
    </tbody>
  </table>
  <a href={parcel.link} target="_blank" rel="noopener noreferrer">Άνοιγμα στο Κτηματολόγιο</a>
{/snippet}

{#snippet verdictButtons(parcel: Parcel)}
  {@const current = verdictOf(parcel)}
  <div class="verdicts">
    {#each VERDICTS as verdict (verdict)}
      <button
        aria-pressed={current === verdict}
        style:--colour={VERDICT_COLOURS[verdict]}
        onclick={() => saveVerdict(parcel.kaek, current === verdict ? null : verdict)}>{verdict.toUpperCase()}</button
      >
    {/each}
  </div>
{/snippet}

{#snippet noteView(note: Note)}
  {#if note.id === staleDeleteId}
    <p class="notice">Someone else changed this note, so it was not deleted. Delete again if you still want to.</p>
  {/if}
  <p>{note.text}</p>
  <small>{new Date(note.updated_at).toLocaleString()}</small>
  <button onclick={() => startEdit(note)}>Edit</button>
  <button onclick={() => remove(note)}>Delete</button>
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
  <textarea bind:value={editText} rows="3"></textarea>
  {#if live}
    <button onclick={saveEdit}>Save</button>
  {/if}
  <button onclick={() => (editing = null)}>Cancel</button>
{/snippet}

{#snippet composer()}
  <textarea bind:value={draft} rows="3" placeholder={parcel ? "Add a note" : "Add note here"}></textarea>
  <button onclick={add} disabled={!draft.trim()}>Add note</button>
{/snippet}

<div class="popup">
  {#if parcel}
    {@render details(parcel)}
    {@render verdictButtons(parcel)}
  {/if}

  {#if shown.length}
    <ul>
      {#each shown as note (note.id)}
        <li>
          <span class="dot" style:background={colourOf(note.visitor)}></span>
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
</div>

<style>
  .popup {
    font-size: 13px;
  }
  .verdicts {
    display: flex;
    gap: 4px;
    margin-top: 6px;
  }
  .verdicts button {
    flex: 1;
    border: 2px solid var(--colour);
    border-radius: 4px;
    background: #fff;
    font-weight: 600;
    cursor: pointer;
  }
  .verdicts button[aria-pressed="true"] {
    background: var(--colour);
  }
  table {
    border-collapse: collapse;
    margin-bottom: 4px;
  }
  th,
  td {
    text-align: left;
    padding: 2px 6px 2px 0;
    vertical-align: top;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0;
  }
  li {
    border-top: 1px solid #ddd;
    padding: 4px 0 4px 16px;
    position: relative;
  }
  .dot {
    position: absolute;
    left: 0;
    top: 8px;
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  p {
    margin: 0 0 2px;
    white-space: pre-wrap;
  }
  small {
    color: #666;
    margin-right: 6px;
  }
  .notice {
    color: #b00020;
  }
  blockquote {
    margin: 0 0 4px;
    padding-left: 6px;
    border-left: 3px solid #ccc;
    white-space: pre-wrap;
  }
  textarea {
    box-sizing: border-box;
    width: 100%;
    margin-top: 6px;
  }
</style>
