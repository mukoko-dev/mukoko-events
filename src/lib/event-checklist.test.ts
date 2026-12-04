import { describe, it, expect } from "vitest";
import type { Event } from "@/lib/api";
import {
  buildEventChecklist,
  parseEditFocus,
  isLocationPending,
  hasChosenCategory,
} from "./event-checklist";

/** A quick-created event: title, time and "to be announced" only. */
function quickEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    shortCode: "abc1234",
    slug: "braai",
    name: "Braai at Tendai's",
    description: "",
    startDate: "2027-01-15T15:00:00.000Z",
    date: { day: "15", month: "Jan", full: "", time: "" },
    location: {
      type: "Place",
      name: "",
      addressLocality: "",
      addressCountry: "",
    },
    // No category chosen: the mapper falls back to the schema.org type.
    category: "SocialEvent",
    keywords: [],
    attendeeCount: 0,
    eventAttendanceMode: "OfflineEventAttendanceMode",
    organizer: { name: "Tendai", initials: "T", eventCount: 0 },
    offers: { price: 0 },
    ...overrides,
  } as Event;
}

describe("buildEventChecklist", () => {
  it("lists every deferred step as not done for a quick-created event", () => {
    const items = buildEventChecklist(quickEvent());
    expect(items.map((i) => i.key)).toEqual([
      "location",
      "cover",
      "description",
      "category",
      "capacity",
    ]);
    expect(items.every((i) => !i.done)).toBe(true);
  });

  it("links each item to the matching editor on the edit page", () => {
    const items = buildEventChecklist(quickEvent());
    for (const item of items) {
      expect(item.href).toBe(`/events/event-1/edit?focus=${item.key}`);
    }
  });

  it("marks items done as the host enriches the event", () => {
    const items = buildEventChecklist(
      quickEvent({
        location: {
          type: "Place",
          name: "Book Café",
          addressLocality: "Harare",
          addressCountry: "Zimbabwe",
        },
        image: "https://example.com/cover.jpg",
        description: "Bring a book, take a book.",
        category: "literature-books",
        keywords: ["literature-books"],
        maximumAttendeeCapacity: 40,
      }),
    );
    expect(items.find((i) => i.key === "location")).toBeUndefined();
    expect(items.every((i) => i.done)).toBe(true);
  });

  it("counts a ticket link as done for capacity/tickets", () => {
    const items = buildEventChecklist(
      quickEvent({ offers: { url: "https://tickets.example.com" } }),
    );
    expect(items.find((i) => i.key === "capacity")?.done).toBe(true);
  });

  it("only offers calendar and circle steps to hosts who have them", () => {
    expect(
      buildEventChecklist(quickEvent()).some(
        (i) => i.key === "calendar" || i.key === "circle",
      ),
    ).toBe(false);
    const items = buildEventChecklist(
      quickEvent({ calendarId: "cal-1" }),
      { hasCalendars: true, hasCircles: true },
    );
    expect(items.find((i) => i.key === "calendar")?.done).toBe(true);
    expect(items.find((i) => i.key === "circle")?.done).toBe(false);
  });
});

describe("isLocationPending", () => {
  it("is pending for 'to be announced' and for online without a link", () => {
    expect(isLocationPending(quickEvent())).toBe(true);
    expect(
      isLocationPending(
        quickEvent({ eventAttendanceMode: "OnlineEventAttendanceMode" }),
      ),
    ).toBe(true);
    expect(
      isLocationPending(
        quickEvent({
          eventAttendanceMode: "OnlineEventAttendanceMode",
          meetingUrl: "https://meet.google.com/x",
        }),
      ),
    ).toBe(false);
  });
});

describe("hasChosenCategory", () => {
  it("ignores the schema.org fallback category", () => {
    expect(hasChosenCategory(quickEvent())).toBe(false);
    expect(
      hasChosenCategory(
        quickEvent({ category: "music", keywords: ["music", "jazz"] }),
      ),
    ).toBe(true);
  });
});

describe("parseEditFocus", () => {
  it("accepts known editor keys only", () => {
    expect(parseEditFocus("cover")).toBe("cover");
    expect(parseEditFocus(["description", "x"])).toBe("description");
    expect(parseEditFocus("<script>")).toBeNull();
    expect(parseEditFocus(undefined)).toBeNull();
  });
});
