import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

const placesGeo = { find: vi.fn() };
vi.mock("@/lib/mongo/databases", () => ({
  placesGeoCollection: vi.fn(async () => placesGeo),
}));

import { resolveCityCentroids, MAX_REMOTE_LOOKUPS } from "./city-centroids";
import { cityKey } from "./event-position";

const point = (lat: number, lng: number) => ({
  type: "Point",
  coordinates: [lng, lat],
});

const GEO = [
  { _id: "c-gb", name: "United Kingdom", geoType: "country" },
  { _id: "c-ca", name: "Canada", geoType: "country" },
  { _id: "p-on", name: "Ontario", geoType: "province", parentPlaceId: "c-ca" },
  {
    _id: "london-gb",
    name: "London",
    geoType: "city",
    parentPlaceId: "c-gb",
    geo: point(51.5074, -0.1278),
  },
  {
    _id: "london-ca",
    name: "London",
    geoType: "city",
    parentPlaceId: "p-on",
    geo: point(42.9849, -81.2453),
  },
];

/** A tiny in-memory stand-in for the three placesGeo queries the resolver makes. */
function fakeFind(filter: Record<string, unknown>) {
  let docs: Record<string, unknown>[] = [];
  const nameMatches = (name: unknown, ors: unknown) =>
    (ors as { name: { $regex: string } }[]).some((o) =>
      new RegExp(o.name.$regex, "i").test(String(name)),
    );
  if (filter._id) {
    const ids = (filter._id as { $in: string[] }).$in;
    docs = GEO.filter((d) => ids.includes(d._id));
  } else if (filter.geoType === "country") {
    docs = GEO.filter(
      (d) => d.geoType === "country" && nameMatches(d.name, filter.$or),
    );
  } else {
    docs = GEO.filter(
      (d) => d.geoType === "city" && nameMatches(d.name, filter.$or),
    );
  }
  const cursor = {
    limit: () => cursor,
    toArray: async () => docs,
  };
  return cursor;
}

function nominatimHit(lat: number, lng: number) {
  return {
    ok: true,
    json: async () => ({ features: [{ geometry: point(lat, lng) }] }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  placesGeo.find.mockImplementation(fakeFind);
  global.fetch = vi.fn();
});

describe("resolveCityCentroids", () => {
  it("resolves catalogue cities and disambiguates namesakes by country", async () => {
    const out = await resolveCityCentroids([
      { city: "London", country: "United Kingdom" },
      { city: "london", country: "Canada" },
    ]);
    expect(out[cityKey("London", "United Kingdom")]).toEqual([
      51.5074, -0.1278,
    ]);
    // London, Ontario sits under a province, one level below Canada.
    expect(out[cityKey("London", "Canada")]).toEqual([42.9849, -81.2453]);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("falls back to Nominatim for a city the catalogue doesn't hold", async () => {
    vi.mocked(global.fetch).mockResolvedValue(
      nominatimHit(35.6762, 139.6503) as unknown as Response,
    );
    const out = await resolveCityCentroids([
      { city: "Tokyo", country: "Japan" },
    ]);
    expect(out[cityKey("Tokyo", "Japan")]).toEqual([35.6762, 139.6503]);
    const url = new URL(vi.mocked(global.fetch).mock.calls[0][0] as URL);
    expect(url.searchParams.get("city")).toBe("Tokyo");
    expect(url.searchParams.get("countrycodes")).toBe("jp");
  });

  it("caps Nominatim lookups and de-duplicates cities", async () => {
    vi.mocked(global.fetch).mockResolvedValue(
      nominatimHit(1, 1) as unknown as Response,
    );
    const refs = Array.from({ length: MAX_REMOTE_LOOKUPS + 3 }, (_, i) => ({
      city: `Town ${i}`,
      country: "Japan",
    }));
    await resolveCityCentroids([...refs, ...refs]);
    expect(global.fetch).toHaveBeenCalledTimes(MAX_REMOTE_LOOKUPS);
  });

  it("never throws: a failing catalogue and geocoder just leave cities out", async () => {
    placesGeo.find.mockImplementation(() => {
      throw new Error("no cluster");
    });
    vi.mocked(global.fetch).mockRejectedValue(new Error("offline"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(
      resolveCityCentroids([{ city: "Lagos", country: "Nigeria" }]),
    ).resolves.toEqual({});
  });
});
