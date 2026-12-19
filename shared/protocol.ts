export interface Note {
  id: string;
  kaek: string | null;
  lat: number | null;
  lng: number | null;
  text: string;
  visitor: string;
  updated_at: number;
  seq: number;
  deleted_at: number | null;
  photos: number;
}

export type NoteInput = Pick<Note, "id" | "kaek" | "lat" | "lng" | "text"> & { seq?: number };

export const PHOTO_MAX_BYTES = 1_000_000;
export const THUMB_MAX_BYTES = 100_000;
export const PHOTOS_PER_NOTE = 6;
export const PHOTOS_PER_MAP = 300;

export const VERDICTS = ["yes", "maybe", "no"] as const;

export type Verdict = (typeof VERDICTS)[number];

export interface ParcelVerdict {
  kaek: string;
  verdict: Verdict | null;
  updated_at: number | null;
  visitor: string | null;
  seq: number;
}

export interface Visitor {
  id: string;
  name: string;
}

export const NAME_MAX_LENGTH = 40;

export interface CreatedMap {
  id: string;
  token: string;
}

export interface SyncResponse {
  notes: Note[];
  verdicts: ParcelVerdict[];
  visitors: Visitor[];
}

export const NOTE_TEXT_MAX_LENGTH = 4000;
export const JSON_BODY_MAX_BYTES = 32_768;
export const FORM_OVERHEAD_BYTES = 16_384;

export const MAP_ID_RE = /^[0-9a-f]{32}$/;
export const KAEK_RE = /^\d{12}$/;
export const ENTITY_ID_RE = /^[\w-]{1,64}$/;
export const VISITOR_KEY_RE = /^[0-9a-f]{64}$/;

export const NOT_AUTHOR = "Not the note's author";

export const API_VERSION = 10;
