export interface Coords {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_MI = 3958.8;

/** Great-circle distance between two coordinates, in miles. */
export function distanceMi(a: Coords, b: Coords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Resolves a free-text address/city/ZIP to coordinates via OSM Nominatim. */
export async function geocodeAddress(query: string): Promise<Coords | null> {
  // A bare 5-digit ZIP also matches postcodes in other countries.
  const isZip = /^\d{5}$/.test(query.trim());
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1${
    isZip ? "&countrycodes=us" : ""
  }&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("Geocoding request failed.");
  const results = (await res.json()) as { lat: string; lon: string }[];
  if (!results.length) return null;
  return { lat: parseFloat(results[0].lat), lng: parseFloat(results[0].lon) };
}
