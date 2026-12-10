export const visitorId = localStorage.getItem("visitorId") ?? crypto.randomUUID();
localStorage.setItem("visitorId", visitorId);

const PALETTE = [
  "#2563eb",
  "#e11d48",
  "#0d9488",
  "#c2410c",
  "#7c3aed",
  "#0891b2",
  "#c026d3",
  "#4d7c0f",
  "#4f46e5",
  "#be123c",
  "#a16207",
  "#0369a1",
];

export function colourOf(visitor: string): string {
  let hash = 0;
  for (const char of visitor) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}
