import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

// Some modal dependencies import server-only helpers transitively; the
// server actions themselves are mocked below.
vi.mock("server-only", () => ({}));

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, back: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/events/create",
  useSearchParams: () => new URLSearchParams(),
}));

const useAuth = vi.hoisted(() => vi.fn());
vi.mock("@/components/auth/auth-context", () => ({ useAuth }));

const createEvent = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/events", () => ({ createEvent }));

const updateMyProfile = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/profile", () => ({ updateMyProfile }));

vi.mock("@/app/actions/discovery", () => ({
  getCategoriesAction: vi.fn(async () => [
    { id: "music", name: "Music", group: "Entertainment & Media" },
    {
      id: "literature-books",
      name: "Literature & Books",
      group: "Creative Arts",
    },
  ]),
  getCitiesAction: vi.fn(async () => []),
}));
vi.mock("@/app/actions/calendars", () => ({
  getMyCalendarsAction: vi.fn(async () => []),
  getMyCirclesAction: vi.fn(async () => []),
}));
vi.mock("@/app/actions/host-entities", () => ({
  getMyHostEntities: vi.fn(async () => []),
}));
vi.mock("@/app/actions/geocode", () => ({
  resolveCountryTimezone: vi.fn(async () => null),
  ensurePlaceFromOsmSuggestion: vi.fn(async () => null),
}));
vi.mock("@/app/actions/ai", () => ({}));

import CreateEventForm from "./create-event-form";

function fillEssentials(title = "Sunday Music Jam") {
  fireEvent.change(screen.getByLabelText("Event name"), {
    target: { value: title },
  });
  fireEvent.change(screen.getByLabelText("Date"), {
    target: { value: "2027-01-17" },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom has no scrollIntoView or matchMedia; the form and the responsive
  // modals use both.
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    onchange: null,
    dispatchEvent: vi.fn(),
  }));
  useAuth.mockReturnValue({
    user: { id: "u1", name: "Tendai Moyo" },
    refreshUser: vi.fn(),
  });
  createEvent.mockResolvedValue({ id: "event-1", event: {} });
});

describe("CreateEventForm — quick create", () => {
  it("opens on one screen with only the essentials", () => {
    render(<CreateEventForm />);

    expect(screen.getByLabelText("Event name")).toBeInTheDocument();
    expect(screen.getByLabelText("Date")).toBeInTheDocument();
    expect(
      screen.getByRole("radiogroup", { name: /where is it/i }),
    ).toBeInTheDocument();
    // No wizard steps, cover, theme or category on the first screen.
    expect(screen.queryByText(/select category/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/upload cover image/i)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Publish event" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /more options/i }),
    ).toBeInTheDocument();
  });

  it("publishes with a title, a date and 'to be announced', then lands on manage", async () => {
    render(<CreateEventForm />);
    fillEssentials();
    fireEvent.click(screen.getByRole("radio", { name: /to be announced/i }));
    fireEvent.click(screen.getByRole("button", { name: "Publish event" }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    const input = createEvent.mock.calls[0][0];
    expect(input).toMatchObject({
      name: "Sunday Music Jam",
      isOnline: false,
      venue: "",
      placeId: null,
      isFree: true,
      maximumAttendeeCapacity: null,
      image: null,
      visibility: "public",
      hostMode: "person",
    });
    // Category inferred from the title against the loaded catalogue.
    await waitFor(() => expect(input.category).toBe("music"));
    expect(input.coverGradient).toBeTruthy();
    expect(push).toHaveBeenCalledWith("/events/event-1/manage?published=1");
  });

  it("publishes an online event with just the link", async () => {
    render(<CreateEventForm />);
    fillEssentials("Diaspora book club");
    fireEvent.click(screen.getByRole("radio", { name: "Online" }));
    fireEvent.change(screen.getByLabelText("Online link"), {
      target: { value: "https://meet.google.com/abc-defg-hij" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Publish event" }));

    await waitFor(() => expect(createEvent).toHaveBeenCalledTimes(1));
    expect(createEvent.mock.calls[0][0]).toMatchObject({
      isOnline: true,
      meetingUrl: "https://meet.google.com/abc-defg-hij",
      meetingPlatform: "google_meet",
    });
  });

  it("blocks publishing until the essentials are there", async () => {
    render(<CreateEventForm />);
    fireEvent.click(screen.getByRole("button", { name: "Publish event" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/name/i);
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("asks a nameless account for its name inline, not on a separate screen", async () => {
    const refreshUser = vi.fn();
    useAuth.mockReturnValue({ user: { id: "u1", name: "" }, refreshUser });
    render(<CreateEventForm />);

    fireEvent.change(screen.getByLabelText("Your name"), {
      target: { value: "Tendai Moyo" },
    });
    fillEssentials();
    fireEvent.click(screen.getByRole("radio", { name: /to be announced/i }));
    fireEvent.click(screen.getByRole("button", { name: "Publish event" }));

    await waitFor(() => expect(createEvent).toHaveBeenCalled());
    expect(updateMyProfile).toHaveBeenCalledWith({ name: "Tendai Moyo" });
    expect(refreshUser).toHaveBeenCalled();
  });

  it("keeps the full wizard behind 'More options', carrying typed values over", () => {
    render(<CreateEventForm />);
    fillEssentials();
    fireEvent.click(screen.getByRole("button", { name: /more options/i }));

    expect(screen.getByText(/upload cover image/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Event name")).toHaveValue(
      "Sunday Music Jam",
    );
    expect(
      screen.getByRole("button", { name: "Continue" }),
    ).toBeInTheDocument();
  });
});
