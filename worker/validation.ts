import {
  ENTITY_ID_RE,
  FORM_OVERHEAD_BYTES,
  JSON_BODY_MAX_BYTES,
  KAEK_RE,
  NAME_MAX_LENGTH,
  NOTE_TEXT_MAX_LENGTH,
  PHOTO_MAX_BYTES,
  PHOTOS_PER_NOTE,
  THUMB_MAX_BYTES,
  VERDICTS,
  type Note,
  type NoteInput,
  type ParcelVerdict,
} from "../shared/protocol";
import { readBoundedBytes } from "./http";
import { readPhotos } from "./photos";

type Fields = Record<string, unknown>;
type Place = Pick<Note, "kaek" | "lat" | "lng">;

const FORM_MAX_BYTES = PHOTOS_PER_NOTE * (PHOTO_MAX_BYTES + THUMB_MAX_BYTES) + FORM_OVERHEAD_BYTES;
const TOKEN_MAX_LENGTH = 128;

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isEntityId = (value: unknown): value is string => typeof value === "string" && ENTITY_ID_RE.test(value);
const isKaek = (value: unknown): value is string => typeof value === "string" && KAEK_RE.test(value);
const isSeq = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 1;
const isCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;

/** Returns the trimmed string when its length is within the bounds, or null. */
function trimmedWithin(value: unknown, min: number, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}

function parseFields(json: string): Fields | null {
  try {
    const value: unknown = JSON.parse(json);
    return isFields(value) ? value : null;
  } catch {
    return null;
  }
}

/** Reads a JSON object body of at most `maxBytes`; returns null when it isn't one. */
export async function parseJsonBody(request: Request, maxBytes = JSON_BODY_MAX_BYTES): Promise<Fields | null> {
  return parseFields(new TextDecoder().decode(await readBoundedBytes(request, maxBytes)));
}

/** Returns a non-negative integer written in decimal digits, or null. */
export function parseCount(value: string): number | null {
  return /^\d{1,15}$/.test(value) ? Number(value) : null;
}

export const parseSince = (value: string | null) => (value === null ? 0 : parseCount(value));

export function parseSeq(value: string | null): number | null {
  const seq = parseCount(value ?? "");
  return seq !== null && seq >= 1 ? seq : null;
}

export function parsePhotoIndex(value: string): number | null {
  const index = parseCount(value);
  return index !== null && index < PHOTOS_PER_NOTE ? index : null;
}

/** Returns where a note sits: on a parcel (kaek only) or on the map (lat and lng only). */
function parsePlace({ kaek = null, lat = null, lng = null }: Fields): Place | null {
  if (isKaek(kaek) && lat === null && lng === null) return { kaek, lat, lng };
  if (kaek === null && isCoordinate(lat, 90) && isCoordinate(lng, 180)) return { kaek, lat, lng };
  return null;
}

/** Reads a note; a new one needs text or photos, and an edit, which has a `seq`, leaves the photos alone. */
function parseNote(id: string, fields: Fields | null, photoCount: number): NoteInput | null {
  if (!fields || !isEntityId(fields.visitor)) return null;
  const text = trimmedWithin(fields.text, 0, NOTE_TEXT_MAX_LENGTH);
  const { seq } = fields;
  if (text === null || (seq !== undefined && !isSeq(seq))) return null;
  if (seq === undefined ? !text && !photoCount : photoCount) return null;
  const place = parsePlace(fields);
  return place && { id, ...place, text, visitor: fields.visitor, seq: seq as number | undefined };
}

interface NoteBody {
  fields: Fields | null;
  photos: Uint8Array[];
  thumbs: Uint8Array[];
}

/** Reads a form with the note's JSON in `note`, one to six JPEGs in `photo`, and a preview of each in `thumb`. */
async function parseNoteForm(request: Request): Promise<NoteBody | null> {
  const bytes = await readBoundedBytes(request, FORM_MAX_BYTES);
  const headers = { "Content-Type": request.headers.get("Content-Type") ?? "" };
  const form = await new Response(bytes, { headers }).formData().catch(() => null);
  const note = form?.get("note");
  const files = form?.getAll("photo") ?? [];
  const thumbFiles = form?.getAll("thumb") ?? [];
  if (typeof note !== "string" || files.length < 1 || files.length > PHOTOS_PER_NOTE || thumbFiles.length !== files.length) return null;
  const photos = await readPhotos(files, PHOTO_MAX_BYTES);
  const thumbs = photos && (await readPhotos(thumbFiles, THUMB_MAX_BYTES));
  return photos && thumbs && { fields: parseFields(note), photos, thumbs };
}

export interface NoteRequest {
  note: NoteInput;
  photos: Uint8Array[];
  thumbs: Uint8Array[];
}

/** Reads a note sent as JSON, or as a form with photos. */
export async function parseNoteRequest(request: Request, id: string): Promise<NoteRequest | null> {
  const body = request.headers.get("Content-Type")?.startsWith("multipart/form-data")
    ? await parseNoteForm(request)
    : { fields: await parseJsonBody(request), photos: [], thumbs: [] };
  const note = body && parseNote(id, body.fields, body.photos.length);
  return note && { note, photos: body.photos, thumbs: body.thumbs };
}

export function parseVerdict(kaek: string, fields: Fields | null): Pick<ParcelVerdict, "kaek" | "verdict" | "visitor"> | null {
  const { verdict = undefined, visitor = undefined } = fields ?? {};
  if (!isKaek(kaek) || !isEntityId(visitor)) return null;
  if (verdict !== null && !VERDICTS.includes(verdict as never)) return null;
  return { kaek, verdict: verdict as ParcelVerdict["verdict"], visitor };
}

export const parseName = (fields: Fields | null) => trimmedWithin(fields?.name, 1, NAME_MAX_LENGTH);

export const parseToken = (fields: Fields | null) => trimmedWithin(fields?.token, 1, TOKEN_MAX_LENGTH);
