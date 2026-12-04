import "server-only";

/**
 * City centroids for the map-first discovery view — any city, any country.
 *
 * Replaces the hand-typed table of 20 African cities that used to live in
 * `map-client.tsx` (anything not on it was silently dropped from the map).
 * An event without venue coordinates is placed at its city's centroid,
 * resolved in two tiers, the same "our data first, then OSM" order as
 * address search (`src/app/actions/geocode.ts`):
 *
 *   1. `places.placesGeo` — the platform's own city / town / village rows,
 *      matched case-insensitively by name and disambiguated by country
 *      (directly under the country, or one level down under a province).
 *   2. OSM Nominatim — a read-only structured `city` + country lookup for
 *      whatever the catalogue doesn't hold. Capped per request and cached for
 *      a week, to stay inside Nominatim's usage policy (~1 req/sec).
 *
 * Never throws: a failing tier just leaves those cities unresolved, and the
 * map shows those events in its count but without a pin.
 */

import { placesGeoCollection } from "@/lib/mongo/databases";
import type { PlacesGeoDoc } from "@/lib/mongo/types";
import { countryCodeFor } from "@/lib/countries";
import { cityKey, type CityRef, type LatLng } from "./event-position";

export type { CityRef, LatLng };

const NOMINATIM_SEARCH = "https://nominatim.openstreetmap.org/search";
const NOMINATIM_USER_AGENT =
  "mukoko-events/1.0 (+https://events.mukoko.com; events discovery)";
/** Most Nominatim lookups one map render may make (sequential, cached). */
export const MAX_REMOTE_LOOKUPS = 5;
const CITY_GEO_TYPES = ["city", "town", "village"] as const;

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function exactName(name: string) {
  return { $regex: `^${escapeRegex(name.trim())}$`, $options: "i" };
}

/** [lat, lng] from a GeoJSON Point (GeoJSON order is [lng, lat]). */
function pointLatLng(geo: Record<string, unknown> | null | undefined) {
  if (!geo || geo.type !== "Point" || !Array.isArray(geo.coordinates))
    return null;
  const [lng, lat] = (geo.coordinates as unknown[]).map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return [lat, lng] as LatLng;
}

/** Unique, placeable cities, keyed by `cityKey`. */
function uniqueCities(refs: CityRef[]): Map<string, CityRef> {
  const out = new Map<string, CityRef>();
  for (const r of refs) {
    if (!r.city?.trim()) continue;
    const key = cityKey(r.city, r.country);
    if (!out.has(key))
      out.set(key, { city: r.city.trim(), country: (r.country ?? "").trim() });
  }
  return out;
}

/** Tier 1: the platform's own `placesGeo` cities. */
async function fromPlacesGeo(
  wanted: Map<string, CityRef>,
): Promise<Map<string, LatLng>> {
  const found = new Map<string, LatLng>();
  if (wanted.size === 0) return found;
  try {
    const placesGeo = await placesGeoCollection();
    const refs = [...wanted.values()];
    const cityNames = [...new Set(refs.map((r) => r.city.toLowerCase()))];
    const countryNames = [
      ...new Set(refs.map((r) => r.country.toLowerCase()).filter(Boolean)),
    ];

    const candidates = (await placesGeo
      .find({
        geoType: { $in: [...CITY_GEO_TYPES] },
        $or: cityNames.map((n) => ({ name: exactName(n) })),
      } as Parameters<typeof placesGeo.find>[0])
      .limit(cityNames.length * 10)
      .toArray()) as PlacesGeoDoc[];
    if (candidates.length === 0) return found;

    const countries = countryNames.length
      ? ((await placesGeo
          .find({
            geoType: "country",
            $or: countryNames.map((n) => ({ name: exactName(n) })),
          } as Parameters<typeof placesGeo.find>[0])
          .toArray()) as PlacesGeoDoc[])
      : [];
    const countryIdByName = new Map(
      countries.map((c) => [c.name.toLowerCase(), c._id]),
    );

    // One level up (province / region) for cities not directly under a country.
    const parentIds = [
      ...new Set(
        candidates.map((c) => c.parentPlaceId).filter((p): p is string => !!p),
      ),
    ];
    const parents = parentIds.length
      ? ((await placesGeo
          .find({ _id: { $in: parentIds } } as Parameters<
            typeof placesGeo.find
          >[0])
          .toArray()) as PlacesGeoDoc[])
      : [];
    const grandParentOf = new Map(
      parents.map((p) => [p._id, p.parentPlaceId ?? null]),
    );

    for (const [key, ref] of wanted) {
      const named = candidates.filter(
        (c) => c.name.toLowerCase() === ref.city.toLowerCase(),
      );
      if (named.length === 0) continue;
      const countryId = countryIdByName.get(ref.country.toLowerCase());
      let pick: PlacesGeoDoc | undefined;
      if (countryId) {
        pick = named.find(
          (c) =>
            c.parentPlaceId === countryId ||
            (c.parentPlaceId &&
              grandParentOf.get(c.parentPlaceId) === countryId),
        );
      } else {
        // Country not in the catalogue: the most populous namesake.
        pick = [...named].sort(
          (a, b) => (b.population ?? 0) - (a.population ?? 0),
        )[0];
      }
      const ll = pick ? pointLatLng(pick.geo) : null;
      if (ll) found.set(key, ll);
    }
  } catch (e) {
    console.error("[mukoko] city centroid lookup (placesGeo) failed", e);
  }
  return found;
}

/** Tier 2: one structured, read-only Nominatim city lookup. */
async function fromNominatim(ref: CityRef): Promise<LatLng | null> {
  const url = new URL(NOMINATIM_SEARCH);
  url.searchParams.set("format", "geojson");
  url.searchParams.set("city", ref.city);
  const code = countryCodeFor(ref.country);
  if (code) url.searchParams.set("countrycodes", code.toLowerCase());
  else if (ref.country) url.searchParams.set("country", ref.country);
  url.searchParams.set("limit", "1");
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": NOMINATIM_USER_AGENT,
        Accept: "application/geo+json",
      },
      next: { revalidate: 604800 },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      features?: { geometry?: Record<string, unknown> }[];
    };
    return pointLatLng(body.features?.[0]?.geometry);
  } catch {
    return null;
  }
}

/**
 * Resolve a centroid for each distinct city, keyed by `cityKey(city, country)`.
 * Cities neither tier can place are simply absent from the result.
 */
export async function resolveCityCentroids(
  refs: CityRef[],
): Promise<Record<string, LatLng>> {
  const wanted = uniqueCities(refs);
  const found = await fromPlacesGeo(wanted);

  let remote = 0;
  for (const [key, ref] of wanted) {
    if (found.has(key)) continue;
    if (remote >= MAX_REMOTE_LOOKUPS) break;
    remote += 1;
    const ll = await fromNominatim(ref);
    if (ll) found.set(key, ll);
  }
  return Object.fromEntries(found);
}
