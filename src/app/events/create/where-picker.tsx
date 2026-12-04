"use client";

import { useId } from "react";
import { CalendarClock, MapPin, Video } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { LocationMode } from "@/lib/event-quick-create";
import { FormFieldRow } from "./form-field-row";

const MODES: {
  id: LocationMode;
  label: string;
  icon: typeof MapPin;
}[] = [
  { id: "venue", label: "In person", icon: MapPin },
  { id: "online", label: "Online", icon: Video },
  { id: "tba", label: "To be announced", icon: CalendarClock },
];

interface WherePickerProps {
  mode: LocationMode;
  onModeChange: (mode: LocationMode) => void;
  /** Venue name shown on the in-person row, if one is chosen. */
  venue: string;
  /** Secondary line under the venue (city, country or street). */
  venueDetail?: string;
  /** Opens the full place picker (search, address, city). */
  onChooseVenue: () => void;
  meetingUrl: string;
  onMeetingUrlChange: (value: string) => void;
}

/**
 * "Where is it?" — one decision, three answers: a place, an online link, or
 * not decided yet. Used by quick create, the full wizard and the edit form so
 * a host can publish before the venue is confirmed and fill it in later.
 *
 * Only decides which location fields are required; the place search itself
 * stays in `LocationModal`, unchanged.
 */
export function WherePicker({
  mode,
  onModeChange,
  venue,
  venueDetail,
  onChooseVenue,
  meetingUrl,
  onMeetingUrlChange,
}: WherePickerProps) {
  const groupId = useId();
  const urlId = useId();

  return (
    <div data-slot="where-picker" className="space-y-3">
      <div
        role="radiogroup"
        aria-labelledby={`${groupId}-label`}
        className="space-y-2"
      >
        <p
          id={`${groupId}-label`}
          className="text-sm font-medium text-foreground"
        >
          Where is it?
        </p>
        <div className="grid grid-cols-3 gap-2">
          {MODES.map(({ id, label, icon: Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onModeChange(id)}
                className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-foreground hover:bg-elevated"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden />
                <span className="text-center leading-tight">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {mode === "venue" && (
        <FormFieldRow
          icon={<MapPin className="w-5 h-5" aria-hidden />}
          onClick={onChooseVenue}
        >
          <div
            className={`font-medium ${venue ? "" : "text-text-secondary"}`}
          >
            {venue || "Choose the place"}
          </div>
          <div className="text-sm text-text-secondary">
            {venue ? venueDetail || "Tap to change" : "Search or type it in"}
          </div>
        </FormFieldRow>
      )}

      {mode === "online" && (
        <div>
          <label
            htmlFor={urlId}
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Online link
          </label>
          <Input
            id={urlId}
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            value={meetingUrl}
            onChange={(e) => onMeetingUrlChange(e.target.value)}
            placeholder="https://meet.google.com/…"
            aria-describedby={`${urlId}-hint`}
            className="w-full"
          />
          <p id={`${urlId}-hint`} className="mt-1 text-sm text-text-secondary">
            Zoom, Google Meet, Teams or any link. Guests see it after they RSVP.
          </p>
        </div>
      )}

      {mode === "tba" && (
        <p className="rounded-xl bg-surface px-4 py-3 text-sm text-text-secondary">
          Guests will see “Location to be announced”. Add the place from your
          event&apos;s manage page when it is confirmed.
        </p>
      )}
    </div>
  );
}
