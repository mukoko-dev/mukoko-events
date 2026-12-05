/**
 * Where an event sits on the map-first discovery view, shared by the server
 * (which resolves city centroids, `city-centroids.ts`) and the map client.
 * Global by default: nothing here knows about any particular region.
 */

import type { Event } from "@/lib/api";

export type LatLng = [number, number];

export interface CityRef {
  city: string;
  country: string;
}

/**
 * Lookup key for a city centroid. Case- and whitespace-insensitive, and
 * scoped to the country so "London, United Kingdom" and "London, Canada"
 * never share a pin.
 */
export function cityKey(
  city: string | null | undefined,
  country: string | null | undefined,
): string {
  const norm = (v: string | null | undefined) =>
    (v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return `${norm(city)}|${norm(country)}`;
}

/**
 * The city an event is in, or `null` for an online / city-less event. A
 * legacy row that put "Harare, Zimbabwe" in the city field is split, with the
 * stored country winning when there is one.
 */
export function eventCityRef(
  location: Pick<Event["location"], "addressLocality" | "addressCountry">,
): CityRef | null {
  const raw = (location?.addressLocality ?? "").trim();
  if (!raw || raw.toLowerCase() === "online") return null;
  const [city, ...rest] = raw.split(",").map((p) => p.trim());
  if (!city) return null;
  const country = (location.addressCountry ?? "").trim() || rest.join(", ");
  return { city, country };
}

/**
 * Representative [lat, lng] for an event without resolved venue coordinates:
 * a coords blob on the event itself if one is ever surfaced (forward-compat),
 * else its city's centroid from `cityCentroids` (keyed by `cityKey`). `null`
 * when nothing is known — the event stays off the map.
 */
export function eventLatLng(
  ev: Event,
  cityCentroids: Record<string, LatLng>,
): LatLng | null {
  const coords = ev as unknown as { latitude?: unknown; longitude?: unknown };
  if (
    typeof coords.latitude === "number" &&
    typeof coords.longitude === "number"
  ) {
    return [coords.latitude, coords.longitude];
  }
  const ref = eventCityRef(ev.location);
  if (!ref) return null;
  return cityCentroids[cityKey(ref.city, ref.country)] ?? null;
}

/** With no placed events: a world view, centred so Africa sits in the middle. */
export const WORLD_VIEW: { center: LatLng; zoom: number } = {
  center: [8, 20],
  zoom: 2,
};
