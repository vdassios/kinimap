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
}

export const SEARCH_AREA_BOUNDS: [[number, number], [number, number]] = [
  [37.9488434, 23.6870046],
  [38.03276, 23.7904386],
];
