import type { Bounds } from "./geo";

/** Returns the bounds of Nominatim's best match for the query inside the area, or undefined when nothing matches. */
export async function geocode(query: string, area: Bounds): Promise<Bounds | undefined> {
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "1",
    viewbox: area.join(","),
    bounded: "1",
    "accept-language": "el",
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!response.ok) throw new Error(`Nominatim answered ${response.status}`);
  const [place]: { boundingbox: [string, string, string, string] }[] = await response.json();
  if (!place) return undefined;
  const [south, north, west, east] = place.boundingbox.map(Number);
  return [west, south, east, north];
}
