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

export type NoteInput = Pick<Note, "id" | "kaek" | "lat" | "lng" | "text" | "visitor"> & { seq?: number };

export const PHOTO_MAX_BYTES = 1_000_000;
export const PHOTOS_PER_NOTE = 6;
export const PHOTOS_PER_MAP = 300;

export const VERDICTS = ["yes", "maybe", "no"] as const;

export type Verdict = (typeof VERDICTS)[number];

export interface ParcelVerdict {
  kaek: string;
  verdict: Verdict | null;
  updated_at: number | null;
  visitor: string | null;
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

export const API_VERSION = 5;
