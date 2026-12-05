import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

vi.mock("server-only", () => ({}));

const section = vi.hoisted(() => ({ value: "overview" }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "event-1" }),
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(`section=${section.value}`),
}));

vi.mock("@/components/auth/auth-context", () => ({
  useAuth: () => ({
    user: { id: "user-1" },
    accessToken: "token",
    getAccessToken: vi.fn(async () => "token"),
  }),
}));
vi.mock("@/components/auth/auth-guard", () => ({
  AuthGuard: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../event-manage-shell", () => ({
  EventManageShell: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../kiosk/pair-kiosk", () => ({ PairKiosk: () => null }));
vi.mock("./make-it-better", () => ({ MakeItBetter: () => null }));
vi.mock("./event-insights", () => ({ EventInsights: () => null }));
vi.mock("./venue-verify-cta", () => ({ VenueVerifyCta: () => null }));

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const event = {
  id: "event-1",
  shortCode: "abc1234",
  slug: "sunday-jam",
  name: "Sunday Jam",
  category: "Music",
  date: {
    day: "7",
    month: "December",
    full: "Sunday, 7 December 2026",
    time: "14:00",
  },
  location: { name: "The Hall", addressLocality: "Harare" },
  organizer: { name: "Host", initials: "HO" },
  eventAttendanceMode: "OfflineEventAttendanceMode",
  maximumAttendeeCapacity: 50,
  requiresApproval: false,
};

vi.mock("@/app/actions/discovery", () => ({
  findEventAction: vi.fn(async () => event),
}));
const updateEvent = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/events", () => ({ updateEvent }));
const getEventRegistrationsAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/host-registrations", () => ({
  canManageEventAction: vi.fn(async () => true),
  getEventRegistrationsAction,
  updateRegistrationStatusAction: vi.fn(),
  checkinRegistrationAction: vi.fn(),
}));
const deleteEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ deleteEvent }));

import ManageEventPage from "./page";

function renderSection(key: string) {
  section.value = key;
  render(<ManageEventPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  getEventRegistrationsAction.mockResolvedValue([]);
});

describe("manage page: no dead-end controls", () => {
  it("settings hides clone, custom URL and embed placeholders", async () => {
    renderSection("settings");
    await screen.findByText("Event Settings");

    expect(screen.queryByText(/clone event/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^update$/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/embed/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /learn more/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /schedule feedback email/i }),
    ).not.toBeInTheDocument();
  });

  it("registration hides the local-only waitlist switch and dead buttons", async () => {
    renderSection("registration");
    await screen.findByText("Registration Settings");

    expect(screen.queryByText(/enable waitlist/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /customize email/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/new ticket type/i)).not.toBeInTheDocument();
    // The one remaining switch is the persisted approval setting.
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(
      screen.getByRole("switch", { name: /require approval/i }),
    ).toBeInTheDocument();
  });

  it("wires ticket editing to the edit form's ticket editor", async () => {
    renderSection("registration");
    expect(
      await screen.findByRole("link", { name: /edit tickets/i }),
    ).toHaveAttribute("href", "/events/event-1/edit?focus=tickets");
    expect(screen.getByText(/waitlist opens when full/i)).toBeInTheDocument();
  });

  it("guests drops the inert filter, download and 'Guests Shown' buttons", async () => {
    getEventRegistrationsAction.mockResolvedValue([
      {
        id: "reg-1",
        userName: "Tendai Moyo",
        userEmail: "tendai@example.com",
        status: "pending",
        registeredAt: "2026-12-01T10:00:00Z",
      },
      {
        id: "reg-2",
        userName: "Rudo Ncube",
        userEmail: "rudo@example.com",
        status: "approved",
        registeredAt: "2026-12-01T11:00:00Z",
      },
    ]);
    renderSection("guests");
    await screen.findByRole("button", { name: "Approve Tendai Moyo" });
    expect(
      screen.getByRole("button", { name: "Reject Tendai Moyo" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Check in Rudo Ncube" }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: /guests shown/i }),
    ).not.toBeInTheDocument();
    // Every remaining button has an accessible name.
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveAccessibleName();
    }
  });

  it("blasts: hides inert reminder/feedback buttons; Send tells the host when nobody can be emailed", async () => {
    renderSection("blasts");
    await screen.findByText("System Messages");

    expect(
      screen.queryByRole("button", { name: /manage reminders/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /configure feedback/i }),
    ).not.toBeInTheDocument();

    const send = screen.getByRole("button", { name: /^send$/i });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: /blast message/i }), {
      target: { value: "Doors open at 2" },
    });
    expect(send).toBeEnabled();
    fireEvent.click(send);
    expect(toast.info).toHaveBeenCalledWith("No confirmed guests to email yet");
  });
});

describe("manage page: cancelling is not deleting", () => {
  it("Cancel Event marks the event cancelled and never deletes it", async () => {
    updateEvent.mockResolvedValue({ id: "event-1", event });
    renderSection("settings");
    fireEvent.click(await screen.findByText("Cancel Event"));
    const dialog = await screen.findByText("Cancel Event?");
    expect(dialog).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", { name: /^cancel event$/i });
    fireEvent.click(buttons[buttons.length - 1]);

    await vi.waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith("event-1", {
        status: "cancelled",
      }),
    );
    expect(deleteEvent).not.toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith("Event cancelled");
  });
});
