import { describe, it, expect } from "vitest";
import {
  validateEssentials,
  endTimeAfter,
  inferCategoryId,
  meetingPlatformFromUrl,
  type EssentialsInput,
} from "./event-quick-create";

const base: EssentialsInput = {
  name: "Harare Book Swap",
  eventDate: "2027-01-15",
  startTime: "17:00",
  endTime: "18:00",
  locationMode: "tba",
  venue: "",
  meetingUrl: "",
};

describe("validateEssentials — only title, time and where block publishing", () => {
  it("accepts the minimum: name, date, start time and 'to be announced'", () => {
    expect(validateEssentials(base)).toBeNull();
  });

  it("does not require a category, description, cover, capacity or city", () => {
    // None of those fields are even part of the essentials input.
    expect(validateEssentials({ ...base, endTime: "" })).toBeNull();
  });

  it("requires a name", () => {
    expect(validateEssentials({ ...base, name: "   " })).toMatch(/name/i);
  });

  it("requires a date and start time", () => {
    expect(validateEssentials({ ...base, eventDate: "" })).toMatch(/date/i);
    expect(validateEssentials({ ...base, startTime: "" })).toMatch(/start/i);
  });

  it("rejects an end time that is not after the start", () => {
    expect(validateEssentials({ ...base, endTime: "16:00" })).toMatch(
      /end time/i,
    );
  });

  it("in person needs a place name but no city", () => {
    expect(validateEssentials({ ...base, locationMode: "venue" })).toMatch(
      /to be announced/i,
    );
    expect(
      validateEssentials({
        ...base,
        locationMode: "venue",
        venue: "Book Café",
      }),
    ).toBeNull();
  });

  it("online needs a valid http(s) link", () => {
    expect(validateEssentials({ ...base, locationMode: "online" })).toMatch(
      /link/i,
    );
    expect(
      validateEssentials({
        ...base,
        locationMode: "online",
        meetingUrl: "javascript:alert(1)",
      }),
    ).toMatch(/valid link/i);
    expect(
      validateEssentials({
        ...base,
        locationMode: "online",
        meetingUrl: "https://meet.google.com/abc-defg-hij",
      }),
    ).toBeNull();
  });
});

describe("endTimeAfter", () => {
  it("keeps an end time that is already after the start", () => {
    expect(endTimeAfter("17:00", "19:30")).toBe("19:30");
  });

  it("moves the end to one hour after a later start", () => {
    expect(endTimeAfter("19:15", "18:00")).toBe("20:15");
  });

  it("caps at 23:59 instead of wrapping past midnight", () => {
    expect(endTimeAfter("23:30", "18:00")).toBe("23:59");
  });
});

describe("inferCategoryId", () => {
  const categories = [
    { id: "technology", name: "Technology" },
    { id: "music", name: "Music" },
    { id: "literature-books", name: "Literature & Books" },
    { id: "football", name: "Football" },
    { id: "other-sports", name: "Other Sports" },
  ];

  it("matches a title word to a category by prefix", () => {
    expect(inferCategoryId("Harare Tech Meetup", categories)).toBe(
      "technology",
    );
    expect(inferCategoryId("Book swap at the park", categories)).toBe(
      "literature-books",
    );
    expect(inferCategoryId("Sunday Music Jam", categories)).toBe("music");
  });

  it("returns null when nothing matches", () => {
    expect(inferCategoryId("Braai at Tendai's", categories)).toBeNull();
  });

  it("returns null when the title matches more than one category", () => {
    expect(inferCategoryId("Football and music night", categories)).toBeNull();
  });

  it("ignores short words and stop words", () => {
    expect(inferCategoryId("The other one", categories)).toBeNull();
  });
});

describe("meetingPlatformFromUrl", () => {
  it("recognises the common platforms", () => {
    expect(meetingPlatformFromUrl("https://us02web.zoom.us/j/123")).toBe(
      "zoom",
    );
    expect(meetingPlatformFromUrl("https://meet.google.com/abc")).toBe(
      "google_meet",
    );
    expect(
      meetingPlatformFromUrl("https://teams.microsoft.com/l/meetup-join/x"),
    ).toBe("teams");
  });

  it("returns null for other or invalid links", () => {
    expect(meetingPlatformFromUrl("https://example.com/live")).toBeNull();
    expect(meetingPlatformFromUrl("not a url")).toBeNull();
    expect(meetingPlatformFromUrl("https://zoom.us.evil.example")).toBeNull();
  });
});
