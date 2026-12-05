import { describe, expect, it, vi } from "vitest";

// The Discover Standard's head (#161) needs a 1200×630 Open Graph image. A
// page's `openGraph` replaces the layout's, so /discover must carry its own.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/mongo/lookups", () => ({
  listCategoriesWithCounts: vi.fn(),
  listCitiesWithCounts: vi.fn(),
}));
vi.mock("@/lib/circles", () => ({ listFeaturedCircles: vi.fn() }));
vi.mock("@/lib/mongo/calendars", () => ({ listFeaturedCalendars: vi.fn() }));
vi.mock("./discover-browse", () => ({ DiscoverBrowse: () => null }));

import { metadata } from "./page";

describe("/discover metadata", () => {
  it("has its own 1200×630 Open Graph image from the shared template", () => {
    const images = metadata.openGraph?.images as {
      url: string;
      width: number;
      height: number;
    }[];
    expect(images).toHaveLength(1);
    expect(images[0].url).toMatch(/^\/api\/og\?type=default&title=Discover/);
    expect(images[0]).toMatchObject({ width: 1200, height: 630 });
  });

  it("keeps the en_GB locale and the canonical, and a large Twitter card", () => {
    expect(metadata.openGraph).toMatchObject({ locale: "en_GB" });
    expect(metadata.alternates?.canonical as string).toMatch(/\/discover$/);
    expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
  });
});
