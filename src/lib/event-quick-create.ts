/**
 * Quick create — the essentials-only path for publishing an event.
 *
 * A first-time host should be able to publish with three things: a title, a
 * date/time, and where it happens (a place, an online link, or "to be
 * announced"). Everything else (cover, description, category, capacity,
 * tickets, calendar, circle, theme) has a safe default and can be added after
 * publishing. These helpers are pure so the create wizard, the edit form and
 * the tests share one set of rules.
 */

/** Where the event happens. "tba" = in person, place not confirmed yet. */
export type LocationMode = "venue" | "online" | "tba";

export interface EssentialsInput {
  name: string;
  /** Local `yyyy-mm-dd`. */
  eventDate: string;
  /** Local `HH:mm`. */
  startTime: string;
  /** Local `HH:mm`. */
  endTime: string;
  locationMode: LocationMode;
  venue: string;
  meetingUrl: string;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Validate only what publishing actually needs. Returns the first problem as
 * a plain sentence, or null when the event can be published.
 */
export function validateEssentials(input: EssentialsInput): string | null {
  if (!input.name.trim()) return "Give your event a name";
  if (!input.eventDate) return "Pick a date for your event";
  if (!input.startTime) return "Pick a start time";
  if (input.endTime && input.endTime <= input.startTime)
    return "End time must be after start time";
  if (input.locationMode === "venue" && !input.venue.trim())
    return "Add the place, or choose “To be announced”";
  if (input.locationMode === "online") {
    const url = input.meetingUrl.trim();
    if (!url) return "Add the online link, or choose “To be announced”";
    if (!isHttpUrl(url))
      return "Enter a valid link (for example https://meet.google.com/…)";
  }
  return null;
}

/**
 * Keep the end time after the start time when the host moves the start. Adds
 * one hour, capped at 23:59 (events that cross midnight are a "More options"
 * edit, as before).
 */
export function endTimeAfter(startTime: string, endTime: string): string {
  if (!startTime || (endTime && endTime > startTime)) return endTime;
  const [h, m] = startTime.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return endTime;
  const next = h + 1;
  if (next > 23) return "23:59";
  return `${String(next).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export type MeetingPlatform = "zoom" | "google_meet" | "teams" | "other";

/** Recognise the meeting platform from a pasted link, or null if unknown. */
export function meetingPlatformFromUrl(url: string): MeetingPlatform | null {
  let host: string;
  try {
    host = new URL(url.trim()).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (host === "zoom.us" || host.endsWith(".zoom.us")) return "zoom";
  if (host === "meet.google.com") return "google_meet";
  if (host === "teams.microsoft.com" || host === "teams.live.com")
    return "teams";
  return null;
}

interface CategoryLike {
  id: string;
  name: string;
}

const STOP_WORDS = new Set([
  "and",
  "the",
  "with",
  "for",
  "other",
  "news",
  "local",
  "world",
]);

function words(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
}

/**
 * Guess a category from the event title against the live category catalogue
 * (data-driven: no category names are hardcoded here). A title word matches a
 * category word when one is a prefix of the other ("tech" ~ "technology",
 * "books" ~ "book"), using words of 4+ letters only. Returns null when nothing
 * matches or the match is ambiguous, so a wrong guess is rarer than no guess;
 * the host can always pick one after publishing.
 */
export function inferCategoryId(
  title: string,
  categories: CategoryLike[],
): string | null {
  const titleWords = words(title);
  if (titleWords.length === 0) return null;
  const matches = categories.filter((c) => {
    const catWords = words(`${c.name} ${c.id.replace(/-/g, " ")}`);
    return catWords.some((cw) =>
      titleWords.some(
        (tw) =>
          (tw.length >= 4 && cw.startsWith(tw)) ||
          (cw.length >= 4 && tw.startsWith(cw)),
      ),
    );
  });
  return matches.length === 1 ? matches[0].id : null;
}
