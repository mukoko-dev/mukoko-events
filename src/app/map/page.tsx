import { Suspense } from "react";
import { MapClient } from "./map-client";
import { getEventsAction } from "@/app/actions/discovery";
import { resolveCityCentroids, type LatLng } from "@/lib/map/city-centroids";
import { eventCityRef, type CityRef } from "@/lib/map/event-position";

export const metadata = {
  title: "Map",
  description: "Discover events across the map with terrain-banded clusters.",
};

// ISR like /discover: without it the page was fully static, so the events
// (and their city pins) were whatever existed at build time. Nominatim
// centroid lookups are fetch-cached for a week, so a regeneration only asks
// for cities it hasn't seen.
export const revalidate = 60;

export default async function MapPage() {
  // Server-fetched events as the initial payload — the client takes over
  // from there for filter / selection state.
  let initialEvents: Awaited<ReturnType<typeof getEventsAction>>["events"] = [];
  try {
    const res = await getEventsAction({ limit: 100 });
    initialEvents = res.events;
  } catch {
    initialEvents = [];
  }

  // A centroid for every event city, wherever it is in the world (places
  // catalogue first, then OSM). Events whose venue resolves to real
  // coordinates on the client are upgraded from these.
  let cityCentroids: Record<string, LatLng> = {};
  try {
    cityCentroids = await resolveCityCentroids(
      initialEvents
        .map((ev) => eventCityRef(ev.location))
        .filter((r): r is CityRef => r !== null),
    );
  } catch {
    cityCentroids = {};
  }

  return (
    <Suspense fallback={null}>
      <MapClient initialEvents={initialEvents} cityCentroids={cityCentroids} />
    </Suspense>
  );
}
