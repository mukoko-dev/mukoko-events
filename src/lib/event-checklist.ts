/**
 * "Make it better" — the post-publish checklist a host sees on the manage
 * overview. Quick create publishes with only a title, a time and a place; this
 * turns everything that was deferred into optional, one-tap follow-ups, each
 * deep-linking to the matching editor on `/events/:id/edit?focus=…`.
 *
 * Pure: it reads only the mapped `Event` plus two flags the caller resolves
 * (whether the host owns any calendars / circles), so it is trivially
 * unit-testable and renders the same on any surface.
 */

import type { Event } from "@/lib/api";

/** Editor sections the edit page can open directly (`?focus=`). */
export const EDIT_FOCUS_KEYS = [
  "cover",
  "description",
  "category",
  "location",
  "date",
  "capacity",
  "tickets",
  "theme",
  "calendar",
  "circle",
  "visibility",
] as const;

export type EditFocus = (typeof EDIT_FOCUS_KEYS)[number];

export function parseEditFocus(
  value: string | string[] | null | undefined,
): EditFocus | null {
  const v = Array.isArray(value) ? value[0] : value;
  return EDIT_FOCUS_KEYS.includes(v as EditFocus) ? (v as EditFocus) : null;
}

export interface ChecklistItem {
  key: EditFocus;
  title: string;
  hint: string;
  href: string;
  done: boolean;
}

export interface ChecklistContext {
  /** The host curates at least one calendar. */
  hasCalendars?: boolean;
  /** The host owns at least one circle. */
  hasCircles?: boolean;
}

/** True when the event's location still needs confirming. */
export function isLocationPending(event: Event): boolean {
  if (event.eventAttendanceMode === "OnlineEventAttendanceMode")
    return !event.meetingUrl;
  return !event.location?.name?.trim();
}

/** True when a category was actually chosen (not the schema.org fallback). */
export function hasChosenCategory(event: Event): boolean {
  return Boolean(event.category) && event.keywords.includes(event.category);
}

export function buildEventChecklist(
  event: Event,
  ctx: ChecklistContext = {},
): ChecklistItem[] {
  const edit = (focus: EditFocus) => `/events/${event.id}/edit?focus=${focus}`;
  const items: ChecklistItem[] = [];

  if (isLocationPending(event)) {
    items.push({
      key: "location",
      title: "Confirm where it happens",
      hint: "Add the venue or online link once you know it.",
      href: edit("location"),
      done: false,
    });
  }

  items.push(
    {
      key: "cover",
      title: "Add a cover photo",
      hint: "Your event has a generated cover; a photo stands out more.",
      href: edit("cover"),
      done: Boolean(event.image),
    },
    {
      key: "description",
      title: "Tell people what to expect",
      hint: "A few lines about the programme, who it is for, what to bring.",
      href: edit("description"),
      done: Boolean(event.description?.trim()),
    },
    {
      key: "category",
      title: "Pick a category",
      hint: "Helps people find your event in Discover.",
      href: edit("category"),
      done: hasChosenCategory(event),
    },
    {
      key: "capacity",
      title: "Set capacity or tickets",
      hint: "Optional: events are free with unlimited spaces by default.",
      href: edit("capacity"),
      done:
        event.maximumAttendeeCapacity != null || Boolean(event.offers?.url),
    },
  );

  if (ctx.hasCalendars) {
    items.push({
      key: "calendar",
      title: "Add it to one of your calendars",
      hint: "Followers of the calendar will see it in their stream.",
      href: edit("calendar"),
      done: Boolean(event.calendarId),
    });
  }

  if (ctx.hasCircles) {
    items.push({
      key: "circle",
      title: "Share it with your circle",
      hint: "Show it on your circle's page for its members.",
      href: edit("circle"),
      done: Boolean(event.eventCircleId),
    });
  }

  return items;
}
