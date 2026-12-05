"use server";

/**
 * The host's "Make it better" checklist for one event (manage overview).
 *
 * Host-gated (`canManageEventAction`), so it may read the event with every
 * circle id kept (a private circle the host linked still counts as done).
 * Never throws into the page: any failure returns an empty list and the
 * checklist simply does not render.
 */

import { getEventByIdOrSlug } from "@/lib/mongo/events";
import { canManageEventAction } from "@/app/actions/host-registrations";
import { getMyCalendarsAction, getMyCirclesAction } from "./calendars";
import { buildEventChecklist, type ChecklistItem } from "@/lib/event-checklist";

export async function getEventChecklistAction(
  eventId: string,
): Promise<ChecklistItem[]> {
  try {
    if (!(await canManageEventAction(eventId))) return [];
    const [event, calendars, circles] = await Promise.all([
      getEventByIdOrSlug(eventId, { keepAllCircleIds: true }),
      getMyCalendarsAction().catch(() => []),
      getMyCirclesAction().catch(() => []),
    ]);
    if (!event) return [];
    return buildEventChecklist(event, {
      hasCalendars: calendars.length > 0,
      hasCircles: circles.length > 0,
    });
  } catch (err) {
    console.error("[mukoko] event checklist failed:", err);
    return [];
  }
}
