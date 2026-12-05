import { describe, it, expect } from "vitest";
import type { Event } from "@/lib/api";
import { cityKey, eventCityRef, eventLatLng } from "./event-position";

function ev(addressLocality: string, addressCountry: string): Event {
  return {
    id: "e1",
    location: { name: "Hall", addressLocality, addressCountry },
  } as unknown as Event;
}

describe("cityKey", () => {
  it("is case- and whitespace-insensitive but country-scoped", () => {
    expect(cityKey(" London ", "United  Kingdom")).toBe(
      cityKey("london", "united kingdom"),
    );
    expect(cityKey("London", "Canada")).not.toBe(
      cityKey("London", "United Kingdom"),
    );
  });
});

describe("eventCityRef", () => {
  it("returns the city and country for any city in the world", () => {
    expect(eventCityRef(ev("Tokyo", "Japan").location)).toEqual({
      city: "Tokyo",
      country: "Japan",
    });
  });

  it("splits a legacy 'City, Country' value", () => {
    expect(eventCityRef(ev("Harare, Zimbabwe", "").location)).toEqual({
      city: "Harare",
      country: "Zimbabwe",
    });
  });

  it("returns null for online or blank cities", () => {
    expect(eventCityRef(ev("Online", "").location)).toBeNull();
    expect(eventCityRef(ev("  ", "Japan").location)).toBeNull();
  });
});

describe("eventLatLng", () => {
  const centroids = {
    [cityKey("London", "United Kingdom")]: [51.5074, -0.1278] as [
      number,
      number,
    ],
    [cityKey("Tokyo", "Japan")]: [35.6762, 139.6503] as [number, number],
    [cityKey("Harare", "Zimbabwe")]: [-17.8252, 31.0335] as [number, number],
  };

  it("places events in cities outside Africa", () => {
    expect(eventLatLng(ev("London", "United Kingdom"), centroids)).toEqual([
      51.5074, -0.1278,
    ]);
    expect(eventLatLng(ev("tokyo", "japan"), centroids)).toEqual([
      35.6762, 139.6503,
    ]);
  });

  it("still places African cities, including legacy combined values", () => {
    expect(eventLatLng(ev("Harare, Zimbabwe", ""), centroids)).toEqual([
      -17.8252, 31.0335,
    ]);
  });

  it("prefers coordinates on the event itself", () => {
    const withCoords = {
      ...ev("London", "United Kingdom"),
      latitude: 1,
      longitude: 2,
    } as unknown as Event;
    expect(eventLatLng(withCoords, centroids)).toEqual([1, 2]);
  });

  it("returns null for unknown or online cities", () => {
    expect(eventLatLng(ev("Atlantis", "Nowhere"), centroids)).toBeNull();
    expect(eventLatLng(ev("Online", ""), centroids)).toBeNull();
  });
});
