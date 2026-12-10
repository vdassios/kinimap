<script lang="ts" module>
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
    link: string;
  }
</script>

<script lang="ts">
  import { deleteNote, notesState, saveNote, type Note } from "./notes.svelte";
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
  let editingId = $state<string | null>(null);
  let editText = $state("");

  $effect(() => {
    if (markerId && notes.length === 0) onclose();
  });

  async function add() {
    if (!place || !draft.trim()) return;
    await saveNote({ id: crypto.randomUUID(), ...place, text: draft.trim(), visitor: visitorId });
    draft = "";
    if (!parcel) onclose();
  }

  function startEdit(note: Note) {
    editingId = note.id;
    editText = note.text;
  }

  async function saveEdit(note: Note) {
    if (!editText.trim()) return;
    await saveNote({ ...note, text: editText.trim(), visitor: visitorId });
    editingId = null;
  }

  function remove(note: Note) {
    if (confirm("Delete this note?")) deleteNote(note.id);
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

{#snippet noteView(note: Note)}
  <p>{note.text}</p>
  <small>{new Date(note.updated_at).toLocaleString()}</small>
  <button onclick={() => startEdit(note)}>Edit</button>
  <button onclick={() => remove(note)}>Delete</button>
{/snippet}

{#snippet noteEditor(note: Note)}
  <textarea bind:value={editText} rows="3"></textarea>
  <button onclick={() => saveEdit(note)}>Save</button>
  <button onclick={() => (editingId = null)}>Cancel</button>
{/snippet}

{#snippet composer()}
  <textarea bind:value={draft} rows="3" placeholder={parcel ? "Add a note" : "Add note here"}></textarea>
  <button onclick={add} disabled={!draft.trim()}>Add note</button>
{/snippet}

<div class="popup">
  {#if parcel}
    {@render details(parcel)}
  {/if}

  {#if notes.length}
    <ul>
      {#each notes as note (note.id)}
        <li>
          <span class="dot" style:background={colourOf(note.visitor)}></span>
          {#if editingId === note.id}
            {@render noteEditor(note)}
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
  textarea {
    box-sizing: border-box;
    width: 100%;
    margin-top: 6px;
  }
</style>
