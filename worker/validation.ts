import { FORM_OVERHEAD_BYTES, PHOTO_MAX_BYTES, PHOTOS_PER_NOTE, type Note, type NoteInput } from "../shared/protocol";
import { readPhotos } from "./photos";

type Place = Pick<Note, "kaek" | "lat" | "lng">;

/** Returns where a note sits: on a parcel (kaek only) or on the map (lat and lng only). */
function toPlace({ kaek = null, lat = null, lng = null }: Record<string, unknown>): Place | null {
  if (typeof kaek === "string" && lat === null && lng === null) return { kaek, lat, lng };
  if (kaek === null && typeof lat === "number" && typeof lng === "number") return { kaek, lat, lng };
  return null;
}

/** Reads a note; a new one needs text or photos, and an edit leaves the photos alone. */
function toNote(id: string, body: unknown, hasPhoto: boolean): NoteInput | null {
  if (typeof body !== "object" || body === null) return null;
  const fields = body as Record<string, unknown>;
  const { text, visitor, seq } = fields;
  if (typeof text !== "string" || typeof visitor !== "string") return null;
  const isEdit = typeof seq === "number";
  if (isEdit && hasPhoto) return null;
  if (!isEdit && !text.trim() && !hasPhoto) return null;
  const place = toPlace(fields);
  return place && { id, ...place, text, visitor, seq: isEdit ? seq : undefined };
}

interface NoteBody {
  fields: unknown;
  photos: Uint8Array[];
}

/** Reads a JSON note, or a form with the note's JSON in `note` and up to six JPEGs in `photo`. */
async function readNoteBody(request: Request): Promise<NoteBody | null> {
  if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data")) {
    return { fields: await request.json().catch(() => null), photos: [] };
  }
  const maxBytes = PHOTOS_PER_NOTE * PHOTO_MAX_BYTES + FORM_OVERHEAD_BYTES;
  if (Number(request.headers.get("Content-Length")) > maxBytes) return null;
  const form = await request.formData().catch(() => null);
  const note = form?.get("note");
  const files = form?.getAll("photo") ?? [];
  if (typeof note !== "string" || files.length < 1 || files.length > PHOTOS_PER_NOTE) return null;
  const photos = await readPhotos(files);
  if (!photos) return null;
  try {
    return { fields: JSON.parse(note), photos };
  } catch {
    return null;
  }
}

export interface NoteRequest {
  note: NoteInput;
  photos: Uint8Array[];
}

export async function parseNoteRequest(request: Request, id: string): Promise<NoteRequest | null> {
  const body = await readNoteBody(request);
  const note = body && toNote(id, body.fields, body.photos.length > 0);
  return note && { note, photos: body.photos };
}
