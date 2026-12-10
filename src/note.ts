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
}

export type NoteInput = Pick<Note, "id" | "kaek" | "lat" | "lng" | "text" | "visitor"> & { seq?: number };

export const API_VERSION = 1;
