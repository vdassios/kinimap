export const visitorId = localStorage.getItem("visitorId") ?? crypto.randomUUID();
localStorage.setItem("visitorId", visitorId);

export function colourOf(visitor: string): string {
  let hash = 0;
  for (const char of visitor) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `hsl(${hash % 360}, 70%, 50%)`;
}
