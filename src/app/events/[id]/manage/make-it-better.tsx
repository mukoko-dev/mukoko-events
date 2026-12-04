"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Circle, X } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { getEventChecklistAction } from "@/app/actions/event-checklist";
import type { ChecklistItem } from "@/lib/event-checklist";

/** Per-event dismissal, so hiding it on one event never hides it on another. */
export function checklistDismissKey(eventId: string): string {
  return `mukoko-events:make-it-better-dismissed:${eventId}`;
}

interface MakeItBetterViewProps {
  items: ChecklistItem[];
  onDismiss: () => void;
}

/**
 * Presentational checklist. Renders nothing once every item is done: there is
 * nothing left to suggest, so it gets out of the way.
 */
export function MakeItBetterView({ items, onDismiss }: MakeItBetterViewProps) {
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  if (total === 0 || done === total) return null;

  return (
    <Card data-slot="make-it-better">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle>Make it better</CardTitle>
          <CardDescription>
            Your event is live as it is. These are optional and you can do them
            any time.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label="Hide these suggestions"
          className="shrink-0"
        >
          <X className="h-4 w-4" aria-hidden />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <p className="text-sm text-text-secondary" aria-live="polite">
            {done} of {total} done
          </p>
          <Progress
            value={(done / total) * 100}
            aria-label={`${done} of ${total} suggestions done`}
          />
        </div>
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className="flex min-h-12 items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                {item.done ? (
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 text-primary"
                    aria-hidden
                  />
                ) : (
                  <Circle
                    className="h-5 w-5 shrink-0 text-text-secondary"
                    aria-hidden
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-foreground">
                    {item.title}
                    {item.done && <span className="sr-only"> (done)</span>}
                  </span>
                  <span className="block text-sm text-text-secondary">
                    {item.hint}
                  </span>
                </span>
                <ChevronRight
                  className="h-4 w-4 shrink-0 text-text-secondary"
                  aria-hidden
                />
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/**
 * The "Make it better" card on the manage overview: loads the checklist
 * server-side (host-gated), and remembers a dismissal per event in
 * localStorage so it never nags after the host says no.
 */
export function MakeItBetter({ eventId }: { eventId: string }) {
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let wasDismissed = false;
    try {
      wasDismissed =
        window.localStorage.getItem(checklistDismissKey(eventId)) === "1";
    } catch {
      // Storage blocked (private mode): just show it.
    }
    // localStorage is browser-only, so the dismissal is read after mount.
    setDismissed(wasDismissed);
    if (wasDismissed) return;
    getEventChecklistAction(eventId).then((next) => {
      if (!cancelled) setItems(next);
    });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  if (dismissed) return null;

  return (
    <MakeItBetterView
      items={items}
      onDismiss={() => {
        setDismissed(true);
        try {
          window.localStorage.setItem(checklistDismissKey(eventId), "1");
        } catch {
          // Storage blocked: hidden for this visit only.
        }
      }}
    />
  );
}
