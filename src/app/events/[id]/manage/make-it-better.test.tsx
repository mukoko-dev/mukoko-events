import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ChecklistItem } from "@/lib/event-checklist";

const getEventChecklistAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/event-checklist", () => ({ getEventChecklistAction }));

import {
  MakeItBetter,
  MakeItBetterView,
  checklistDismissKey,
} from "./make-it-better";

const items: ChecklistItem[] = [
  {
    key: "location",
    title: "Confirm where it happens",
    hint: "Add the venue.",
    href: "/events/event-1/edit?focus=location",
    done: false,
  },
  {
    key: "cover",
    title: "Add a cover photo",
    hint: "A photo stands out.",
    href: "/events/event-1/edit?focus=cover",
    done: true,
  },
  {
    key: "description",
    title: "Tell people what to expect",
    hint: "A few lines.",
    href: "/events/event-1/edit?focus=description",
    done: false,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(window.localStorage.getItem).mockReturnValue(null);
});

describe("MakeItBetterView", () => {
  it("shows progress and links every step to its editor", () => {
    render(<MakeItBetterView items={items} onDismiss={vi.fn()} />);

    expect(screen.getByText("Make it better")).toBeInTheDocument();
    expect(screen.getByText("1 of 3 done")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /confirm where it happens/i }),
    ).toHaveAttribute("href", "/events/event-1/edit?focus=location");
    expect(
      screen.getByRole("link", { name: /add a cover photo.*done/i }),
    ).toHaveAttribute("href", "/events/event-1/edit?focus=cover");
  });

  it("says the steps are optional, so it never reads as a blocker", () => {
    render(<MakeItBetterView items={items} onDismiss={vi.fn()} />);
    expect(screen.getByText(/optional/i)).toBeInTheDocument();
  });

  it("renders nothing once every step is done", () => {
    const { container } = render(
      <MakeItBetterView
        items={items.map((i) => ({ ...i, done: true }))}
        onDismiss={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("can be hidden", () => {
    const onDismiss = vi.fn();
    render(<MakeItBetterView items={items} onDismiss={onDismiss} />);
    fireEvent.click(
      screen.getByRole("button", { name: /hide these suggestions/i }),
    );
    expect(onDismiss).toHaveBeenCalled();
  });
});

describe("MakeItBetter", () => {
  it("loads the host's checklist and remembers a dismissal per event", async () => {
    getEventChecklistAction.mockResolvedValue(items);
    render(<MakeItBetter eventId="event-1" />);

    await waitFor(() =>
      expect(screen.getByText("Make it better")).toBeInTheDocument(),
    );
    expect(getEventChecklistAction).toHaveBeenCalledWith("event-1");

    fireEvent.click(
      screen.getByRole("button", { name: /hide these suggestions/i }),
    );
    expect(screen.queryByText("Make it better")).not.toBeInTheDocument();
    expect(window.localStorage.setItem).toHaveBeenCalledWith(
      checklistDismissKey("event-1"),
      "1",
    );
  });

  it("stays hidden, without fetching, after it was dismissed", () => {
    vi.mocked(window.localStorage.getItem).mockReturnValue("1");
    render(<MakeItBetter eventId="event-1" />);
    expect(screen.queryByText("Make it better")).not.toBeInTheDocument();
    expect(getEventChecklistAction).not.toHaveBeenCalled();
  });
});
