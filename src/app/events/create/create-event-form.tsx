"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  Globe,
  Lock,
  ChevronDown,
  AlignLeft,
  AlertCircle,
  ChevronLeft,
  SlidersHorizontal,
} from "lucide-react";
import { uploadMedia, getMediaUrl, type Category } from "@/lib/api";
import { getCategoriesAction, getCitiesAction } from "@/app/actions/discovery";
import { createEvent as createEventAction } from "@/app/actions/events";
import { updateMyProfile } from "@/app/actions/profile";
import { useAuth } from "@/components/auth/auth-context";
import {
  validateEssentials,
  endTimeAfter,
  inferCategoryId,
  meetingPlatformFromUrl,
  type LocationMode,
} from "@/lib/event-quick-create";
import {
  getMyCalendarsAction,
  type MyCalendarSummary,
} from "@/app/actions/calendars";
import { mineralThemes, mineralThemeIds, getThemeColors } from "@/lib/themes";
import {
  zonedTimeToUtcIso,
  resolveEventTimezone,
  timezoneLabel,
} from "@/lib/timezone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DateTimeModal } from "@/components/modals/date-time-modal";
import { LocationModal } from "@/components/modals/location-modal";
import { CategoryModal } from "@/components/modals/category-modal";
import { DescriptionModal } from "@/components/modals/description-modal";
import { TicketingModal } from "@/components/modals/ticketing-modal";
import { CapacityModal } from "@/components/modals/capacity-modal";
import { CoverImageUpload } from "./cover-image-upload";
import { ThemeSelector } from "./theme-selector";
import { EventOptionsCard } from "./event-options-card";
import { FormFieldRow } from "./form-field-row";
import { PublishBar } from "@/components/ui/nyuchi-create-listing";
import { WizardStepIndicator } from "./wizard-step-indicator";
import { HostModePicker, type HostMode } from "./host-mode-picker";
import { normaliseCity } from "@/lib/event-location";
import { WherePicker } from "./where-picker";

/**
 * Quick create is the default: name, when, where, publish. "More options"
 * opens the full three-step wizard (cover, theme, category, description,
 * host, calendar, visibility, approval, tickets, capacity) with everything
 * typed so far carried over. Either way, everything optional can be added
 * after publishing from the event's manage page.
 */
type FormMode = "quick" | "full";

type WizardStep = 1 | 2 | 3;
const STEPS: { id: WizardStep; label: string }[] = [
  { id: 1, label: "About" },
  { id: 2, label: "When & where" },
  { id: 3, label: "Hosting" },
];

// Broad pan-African event categories. The live data source is the
// `engagement.interestCategories` MongoDB collection (40 canonical rows).
// This list is the offline fallback if that lookup is unreachable — kept in
// step with the live rows (slug/name/groupName) so a fallback render never
// shows a different taxonomy than what's actually stored.
const DEFAULT_CATEGORIES: Category[] = [
  { id: "technology", name: "Technology", group: "Technology & Innovation" },
  {
    id: "ai-machine-learning",
    name: "AI & Machine Learning",
    group: "Technology & Innovation",
  },
  {
    id: "crypto-web3",
    name: "Crypto & Web3",
    group: "Technology & Innovation",
  },
  { id: "business", name: "Business", group: "Business & Economy" },
  {
    id: "fintech-mobile-money",
    name: "Fintech & Mobile Money",
    group: "Business & Economy",
  },
  { id: "agriculture", name: "Agriculture", group: "Business & Economy" },
  { id: "investment", name: "Investment", group: "Business & Economy" },
  { id: "real-estate", name: "Real Estate", group: "Business & Economy" },
  { id: "music", name: "Music", group: "Entertainment & Media" },
  { id: "film-tv", name: "Film & TV", group: "Entertainment & Media" },
  {
    id: "gaming-esports",
    name: "Gaming & Esports",
    group: "Entertainment & Media",
  },
  {
    id: "celebrity-pop-culture",
    name: "Celebrity & Pop Culture",
    group: "Entertainment & Media",
  },
  { id: "football", name: "Football", group: "Sports" },
  { id: "other-sports", name: "Other Sports", group: "Sports" },
  { id: "fitness-wellness", name: "Fitness & Wellness", group: "Sports" },
  {
    id: "african-culture",
    name: "African Culture",
    group: "Culture & Society",
  },
  { id: "fashion-style", name: "Fashion & Style", group: "Culture & Society" },
  { id: "food-cuisine", name: "Food & Cuisine", group: "Culture & Society" },
  {
    id: "travel-tourism",
    name: "Travel & Tourism",
    group: "Culture & Society",
  },
  {
    id: "politics-governance",
    name: "Politics & Governance",
    group: "News & Current Affairs",
  },
  { id: "world-news", name: "World News", group: "News & Current Affairs" },
  { id: "local-news", name: "Local News", group: "News & Current Affairs" },
  { id: "education", name: "Education", group: "Education & Knowledge" },
  {
    id: "science-research",
    name: "Science & Research",
    group: "Education & Knowledge",
  },
  { id: "history", name: "History", group: "Education & Knowledge" },
  {
    id: "languages-learning",
    name: "Languages & Learning",
    group: "Education & Knowledge",
  },
  {
    id: "relationships-family",
    name: "Relationships & Family",
    group: "Lifestyle",
  },
  { id: "parenting", name: "Parenting", group: "Lifestyle" },
  {
    id: "spirituality-faith",
    name: "Spirituality & Faith",
    group: "Lifestyle",
  },
  { id: "visual-arts", name: "Visual Arts", group: "Creative Arts" },
  {
    id: "literature-books",
    name: "Literature & Books",
    group: "Creative Arts",
  },
  { id: "comedy-humour", name: "Comedy & Humour", group: "Creative Arts" },
  {
    id: "environment-climate",
    name: "Environment & Climate",
    group: "Environment",
  },
  {
    id: "diaspora-migration",
    name: "Diaspora & Migration",
    group: "Culture & Society",
  },
  {
    id: "housing-urban-development",
    name: "Housing & Urban Development",
    group: "Business & Economy",
  },
  {
    id: "wildlife-conservation",
    name: "Wildlife & Conservation",
    group: "Environment",
  },
  {
    id: "automotive-transport",
    name: "Automotive & Transport",
    group: "Lifestyle",
  },
  {
    id: "mental-health-wellness",
    name: "Mental Health & Wellness",
    group: "Lifestyle",
  },
  {
    id: "african-identity",
    name: "African Identity",
    group: "Culture & Society",
  },
  {
    id: "maker-culture-diy",
    name: "Maker Culture & DIY",
    group: "Creative Arts",
  },
];

const mineralThemeList = mineralThemeIds.map((id) => {
  const theme = mineralThemes[id];
  return {
    id,
    name: theme.name,
    gradient: theme.gradient,
    colors: getThemeColors(id),
  };
});

// Basic URL validation
function isValidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/** Today as a local `yyyy-mm-dd`, the earliest date the picker offers. */
function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function CreateEventForm() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const errorRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<FormMode>("quick");
  const [step, setStep] = useState<WizardStep>(1);
  // A WorkOS account without a name would publish as "My gatherings" (the
  // default host entity takes the person's name). Ask for it inline, on the
  // same screen, instead of a separate gate before the form.
  const needsName = !user?.name || user.name === "User";
  const [hostName, setHostName] = useState("");
  const [selectedTheme, setSelectedTheme] = useState(0);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [eventName, setEventName] = useState("");
  const [requireApproval, setRequireApproval] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Hosting (step 3)
  const [hostMode, setHostMode] = useState<HostMode>("person");
  const [hostEntityId, setHostEntityId] = useState<string | null>(null);

  // Optional calendar attach (NYU-25) — stream the event into one of the
  // host's own calendars. The select only renders when they have any.
  const [calendarId, setCalendarId] = useState<string | null>(null);
  const [myCalendars, setMyCalendars] = useState<MyCalendarSummary[]>([]);

  // Cover image
  const [coverImage, setCoverImage] = useState<string | null>(null);
  const [coverImageFile, setCoverImageFile] = useState<File | null>(null);

  // Form state
  const [description, setDescription] = useState("");
  const [showDescriptionModal, setShowDescriptionModal] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showDateModal, setShowDateModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showCapacityModal, setShowCapacityModal] = useState(false);
  const [showPriceModal, setShowPriceModal] = useState(false);

  // Location
  const [venue, setVenue] = useState("");
  const [address, setAddress] = useState("");
  const [addressSearch, setAddressSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState<{
    addressLocality: string;
    addressCountry: string;
  } | null>(null);
  // The places.places._id behind the venue, when the picker resolved one.
  const [placeId, setPlaceId] = useState<string | null>(null);
  // Resolved from the venue when a location is picked (see LocationModal); an
  // online event or one with no location yet falls back to the organiser's
  // own browser timezone.
  const [selectedTimezone, setSelectedTimezone] = useState<string | null>(null);
  // In person (a place), online (a link), or to be announced.
  const [locationMode, setLocationMode] = useState<LocationMode>("venue");
  const isOnline = locationMode === "online";
  const setIsOnline = (online: boolean) =>
    setLocationMode(online ? "online" : "venue");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingPlatform, setMeetingPlatform] = useState<
    "zoom" | "google_meet" | "teams" | "other"
  >("other");

  // Date/Time
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("17:00");
  const [endTime, setEndTime] = useState("18:00");

  // Category & Tags
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");

  // Capacity & Ticketing
  const [capacity, setCapacity] = useState<number | null>(null);
  const [isFree, setIsFree] = useState(true);
  const [ticketUrl, setTicketUrl] = useState("");

  // Category + city catalogs. Categories are seeded from the static fallback
  // for instant render, then replaced by the live Mongo-backed catalog once it
  // loads. Suggested cities come only from data (cities with published
  // events): no hardcoded regional list. They are a shortcut in the location
  // picker, never an allow-list; any city in any country can be typed in
  // (see ManualCityFields).
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [cities, setCities] = useState<
    { addressLocality: string; addressCountry: string }[]
  >([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [cats, cityList, calendarList] = await Promise.allSettled([
        getCategoriesAction(),
        getCitiesAction(),
        getMyCalendarsAction(),
      ]);
      if (cancelled) return;
      if (cats.status === "fulfilled" && cats.value.length > 0)
        setCategories(cats.value);
      if (cityList.status === "fulfilled" && cityList.value.length > 0)
        setCities(cityList.value);
      if (calendarList.status === "fulfilled")
        setMyCalendars(calendarList.value);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Track if form has been touched for unsaved changes warning
  const [formTouched, setFormTouched] = useState(false);

  // Unsaved changes warning
  useEffect(() => {
    if (!formTouched) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [formTouched]);

  // Mark form as touched when any field changes
  const touchForm = useCallback(() => {
    if (!formTouched) setFormTouched(true);
  }, [formTouched]);

  // Scroll to error when it changes
  useEffect(() => {
    if (error && errorRef.current) {
      errorRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);

  const addTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim().toLowerCase())) {
      setTags([...tags, tagInput.trim().toLowerCase()]);
      setTagInput("");
      touchForm();
    }
  };

  const removeTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
    touchForm();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        setError("Please upload an image file");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError("Image must be less than 5MB");
        return;
      }
      setCoverImageFile(file);
      const reader = new FileReader();
      reader.onload = (e) => setCoverImage(e.target?.result as string);
      reader.readAsDataURL(file);
      touchForm();
    }
  };

  const removeCoverImage = () => {
    setCoverImage(null);
    setCoverImageFile(null);
  };

  // The venue's timezone once a location is picked; the organiser's own
  // browser timezone for online events or before a location is chosen.
  const effectiveTimezone = resolveEventTimezone(isOnline, selectedTimezone);
  const tzLabel = timezoneLabel(effectiveTimezone);

  const formatDateForDisplay = () => {
    if (!eventDate) return "Select Date & Time";
    const date = new Date(eventDate);
    return date.toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  };

  // Only the essentials block publishing: name, date/time, where. Category,
  // cover, description, capacity and tickets all have defaults (see
  // src/lib/event-quick-create.ts) and can be added after publishing.
  const validateStep = useCallback(
    (target: WizardStep): string | null => {
      if (target >= 1) {
        if (needsName && hostName.trim().length < 2)
          return "Add your name so guests know who is hosting";
        if (!eventName.trim()) return "Give your event a name";
      }
      if (target >= 2) {
        const essentials = validateEssentials({
          name: eventName,
          eventDate,
          startTime,
          endTime,
          locationMode,
          venue,
          meetingUrl,
        });
        if (essentials) return essentials;
        if (
          locationMode === "venue" &&
          selectedCity?.addressLocality.trim() &&
          !selectedCity.addressCountry.trim()
        )
          return "Please choose the event's country";
      }
      if (target >= 3) {
        if (capacity !== null && capacity < 1)
          return "Capacity must be at least 1 attendee";
        if (!isFree && ticketUrl.trim() && !isValidUrl(ticketUrl.trim()))
          return "Please enter a valid ticket URL";
        if (
          (hostMode === "organization" || hostMode === "family") &&
          !hostEntityId
        ) {
          return `Pick which ${hostMode} is hosting, or switch back to a personal host`;
        }
      }
      return null;
    },
    [
      needsName,
      hostName,
      eventName,
      eventDate,
      endTime,
      startTime,
      locationMode,
      venue,
      meetingUrl,
      capacity,
      isFree,
      ticketUrl,
      hostMode,
      hostEntityId,
    ],
  );

  const goNext = () => {
    const v = validateStep(step);
    if (v) {
      setError(v);
      return;
    }
    setError(null);
    setStep(((step as number) + 1) as WizardStep);
  };

  const goBack = () => {
    setError(null);
    if (mode === "quick" || step === 1) {
      router.back();
    } else {
      setStep(((step as number) - 1) as WizardStep);
    }
  };

  const openFullForm = () => {
    setError(null);
    setStep(1);
    setMode("full");
  };

  const backToQuick = () => {
    setError(null);
    setMode("quick");
  };

  const handleSubmit = async () => {
    const v = validateStep(3);
    if (v) {
      setError(v);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      // Save the host's name first so the host entity created with their
      // first event carries it (see ensureHostEntityForPerson).
      if (needsName) {
        await updateMyProfile({ name: hostName.trim() });
        await refreshUser();
      }

      // Cover image upload is best-effort — if it fails, fall back to the
      // selected gradient cover rather than blocking publishing.
      let uploadedCoverImageUrl: string | undefined;
      if (coverImageFile) {
        setUploading(true);
        try {
          const uploadResult = await uploadMedia(coverImageFile);
          uploadedCoverImageUrl = getMediaUrl(uploadResult.key);
        } catch {
          uploadedCoverImageUrl = undefined;
        } finally {
          setUploading(false);
        }
      }

      const isoStart = zonedTimeToUtcIso(
        eventDate,
        startTime,
        effectiveTimezone,
      );
      const isoEnd = zonedTimeToUtcIso(eventDate, endTime, effectiveTimezone);

      // In person with a place, or "to be announced" (no venue fields sent).
      const atVenue = locationMode === "venue";
      const result = await createEventAction({
        name: eventName.trim(),
        description: description.trim(),
        startDate: isoStart,
        endDate: isoEnd,
        // No category picked: guess one from the title against the live
        // catalogue, else leave it for the "Make it better" checklist.
        category: category || inferCategoryId(eventName, categories) || null,
        keywords: tags,
        image: uploadedCoverImageUrl ?? null,
        coverGradient: uploadedCoverImageUrl
          ? null
          : mineralThemeList[selectedTheme].gradient,
        isOnline,
        venue: atVenue ? venue.trim() : "",
        streetAddress: atVenue ? address.trim() : "",
        placeId: atVenue ? placeId : null,
        addressLocality: atVenue
          ? normaliseCity(selectedCity)?.addressLocality
          : undefined,
        addressCountry: atVenue
          ? normaliseCity(selectedCity)?.addressCountry
          : undefined,
        timezone: atVenue ? selectedTimezone : null,
        meetingUrl: isOnline ? meetingUrl.trim() : null,
        meetingPlatform: isOnline
          ? (meetingPlatformFromUrl(meetingUrl) ?? meetingPlatform)
          : null,
        maximumAttendeeCapacity: capacity,
        isFree,
        ticketUrl: !isFree && ticketUrl.trim() ? ticketUrl.trim() : null,
        visibility,
        requiresApproval: requireApproval,
        hostMode,
        hostEntityId,
        calendarId,
      });

      setFormTouched(false);
      console.info("[mukoko] event published", {
        eventId: result.id,
        mode,
      });
      // Land on the manage overview: "you're live" + the optional
      // "Make it better" checklist for everything that was deferred.
      router.push(`/events/${result.id}/manage?published=1`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to create event. Please try again.",
      );
      // Only re-enable on failure; on success the page is navigating away.
      setSubmitting(false);
    } finally {
      setUploading(false);
    }
  };

  const publishLabel = uploading
    ? "Uploading image…"
    : mode === "full" && step < 3
      ? "Continue"
      : "Publish event";

  const venueDetail = selectedCity
    ? `${selectedCity.addressLocality}, ${selectedCity.addressCountry}`
    : address;

  const hostNameField = needsName ? (
    <div className="mb-4">
      <label
        htmlFor="create-event-host-name"
        className="block text-sm font-medium text-foreground mb-1.5"
      >
        Your name
      </label>
      <Input
        id="create-event-host-name"
        type="text"
        autoComplete="name"
        value={hostName}
        onChange={(e) => {
          setHostName(e.target.value);
          touchForm();
        }}
        placeholder="Shown to guests as the host"
        aria-required="true"
        className="w-full"
      />
    </div>
  ) : null;

  const eventNameField = (
    <div className="mb-4">
      <label
        htmlFor="create-event-name"
        className="block text-sm font-medium text-foreground mb-1.5"
      >
        Event name
      </label>
      <Input
        id="create-event-name"
        type="text"
        inputMode="text"
        autoCapitalize="words"
        enterKeyHint="next"
        value={eventName}
        onChange={(e) => {
          setEventName(e.target.value);
          touchForm();
        }}
        placeholder="e.g. Harare Tech Meetup"
        aria-required="true"
        className="w-full h-auto text-xl font-semibold bg-surface text-foreground rounded-xl border border-border px-4 py-3 shadow-xs placeholder:text-text-tertiary placeholder:font-normal focus-visible:ring-2 focus-visible:ring-ring/50"
      />
    </div>
  );

  const wherePicker = (
    <WherePicker
      mode={locationMode}
      onModeChange={(m) => {
        setLocationMode(m);
        touchForm();
        if (m === "venue" && !venue) setShowLocationModal(true);
      }}
      venue={venue}
      venueDetail={venueDetail}
      onChooseVenue={() => setShowLocationModal(true)}
      meetingUrl={meetingUrl}
      onMeetingUrlChange={(v) => {
        setMeetingUrl(v);
        touchForm();
      }}
    />
  );

  return (
    // Full-bleed SOLID surface behind the whole wizard so nothing (page washes,
    // entry animations, anything rendered underneath) bleeds through and
    // distracts while creating an event.
    <div className="min-h-dvh bg-background">
      <div className="max-w-150 mx-auto px-4 pb-28">
        <div className="mt-2 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          {mode === "quick" && (
            <section aria-label="Create an event" data-slot="quick-create">
              <p className="text-sm text-text-secondary mb-4">
                Three things and you are live. Add a cover, description,
                category, tickets and more after publishing.
              </p>

              {hostNameField}
              {eventNameField}

              <fieldset className="mb-4">
                <legend className="text-sm font-medium text-foreground mb-1.5">
                  When is it?
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
                  <div>
                    <label
                      htmlFor="quick-date"
                      className="block text-sm text-text-secondary mb-1"
                    >
                      Date
                    </label>
                    <Input
                      id="quick-date"
                      type="date"
                      min={todayLocal()}
                      value={eventDate}
                      onChange={(e) => {
                        setEventDate(e.target.value);
                        touchForm();
                      }}
                      aria-required="true"
                      className="w-full [color-scheme:light_dark]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:contents">
                    <div>
                      <label
                        htmlFor="quick-start"
                        className="block text-sm text-text-secondary mb-1"
                      >
                        Starts
                      </label>
                      <Input
                        id="quick-start"
                        type="time"
                        value={startTime}
                        onChange={(e) => {
                          const next = e.target.value;
                          setStartTime(next);
                          setEndTime((end) => endTimeAfter(next, end));
                          touchForm();
                        }}
                        aria-required="true"
                        className="w-full [color-scheme:light_dark]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="quick-end"
                        className="block text-sm text-text-secondary mb-1"
                      >
                        Ends
                      </label>
                      <Input
                        id="quick-end"
                        type="time"
                        value={endTime}
                        onChange={(e) => {
                          setEndTime(e.target.value);
                          touchForm();
                        }}
                        className="w-full [color-scheme:light_dark]"
                      />
                    </div>
                  </div>
                </div>
                <p className="mt-1 text-sm text-text-secondary">
                  Times in {tzLabel}
                </p>
              </fieldset>

              {wherePicker}

              <Button
                type="button"
                variant="ghost"
                onClick={openFullForm}
                className="mt-4 gap-2 rounded-full"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden />
                More options
              </Button>
            </section>
          )}

          {mode === "full" && (
            <div className="mb-2 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={backToQuick}
                className="rounded-full"
              >
                Fewer options
              </Button>
            </div>
          )}

          {mode === "full" && (
            <WizardStepIndicator currentStep={step} steps={STEPS} />
          )}

          {mode === "full" && step === 1 && (
            <section aria-label="About your event" data-slot="wizard-step-1">
              <CoverImageUpload
                coverImage={coverImage}
                gradient={mineralThemeList[selectedTheme].gradient}
                onImageUpload={handleImageUpload}
                onRemoveImage={removeCoverImage}
              />

              <ThemeSelector
                themes={mineralThemeList}
                selectedIndex={selectedTheme}
                onSelect={(i) => {
                  setSelectedTheme(i);
                  touchForm();
                }}
              />

              <p className="text-sm text-text-secondary mb-3">
                What are we gathering for? Only the name is needed here; the
                cover, theme, category and story are optional.
              </p>

              {hostNameField}
              {eventNameField}

              <FormFieldRow
                icon={
                  <span className="text-lg" aria-hidden>
                    🏷️
                  </span>
                }
                onClick={() => setShowCategoryModal(true)}
              >
                <div
                  className={`font-medium ${!category ? "text-text-secondary" : ""}`}
                >
                  {category
                    ? categories.find((c) => c.id === category)?.name ||
                      category
                    : "Select Category"}
                </div>
                {tags.length > 0 && (
                  <div className="text-sm text-text-tertiary">
                    {tags.map((t) => `#${t}`).join(" ")}
                  </div>
                )}
              </FormFieldRow>

              <FormFieldRow
                icon={<AlignLeft className="w-5 h-5" />}
                onClick={() => setShowDescriptionModal(true)}
                className="mb-2"
              >
                <span
                  className={`font-medium ${description ? "" : "text-text-secondary"}`}
                >
                  {description
                    ? description.slice(0, 60) +
                      (description.length > 60 ? "…" : "")
                    : "Add Description"}
                </span>
              </FormFieldRow>
            </section>
          )}

          {mode === "full" && step === 2 && (
            <section aria-label="When and where" data-slot="wizard-step-2">
              <p className="text-sm text-text-secondary mb-3">
                Pick a moment and a place. Online and in-person are both
                welcome.
              </p>

              <FormFieldRow
                icon={<Clock className="w-5 h-5" />}
                onClick={() => setShowDateModal(true)}
              >
                <div
                  className={`font-medium ${!eventDate ? "text-text-secondary" : ""}`}
                >
                  {formatDateForDisplay()}
                </div>
                <div className="text-sm text-text-tertiary">
                  {eventDate
                    ? `${startTime} — ${endTime} ${tzLabel}`
                    : "Select date and time"}
                </div>
              </FormFieldRow>

              <div className="mt-3">{wherePicker}</div>
            </section>
          )}

          {mode === "full" && step === 3 && (
            <section aria-label="Hosting" data-slot="wizard-step-3">
              <p className="text-sm text-text-secondary mb-3">
                Tell people who&apos;s holding this gathering and how it&apos;s
                being run.
              </p>

              <HostModePicker
                hostMode={hostMode}
                hostEntityId={hostEntityId}
                onChange={(mode, entityId) => {
                  setHostMode(mode);
                  setHostEntityId(entityId);
                  touchForm();
                }}
              />

              {/* Optional calendar attach (NYU-25) — only when the host curates
              any calendars; additive to the wizard state/action pattern. */}
              {myCalendars.length > 0 && (
                <div className="mb-4">
                  <label
                    htmlFor="create-event-calendar"
                    className="block text-sm font-medium text-foreground mb-1.5"
                  >
                    Add to calendar{" "}
                    <span className="text-text-tertiary">(optional)</span>
                  </label>
                  <Select
                    value={calendarId ?? "none"}
                    onValueChange={(v) => {
                      setCalendarId(v === "none" ? null : v);
                      touchForm();
                    }}
                  >
                    <SelectTrigger
                      id="create-event-calendar"
                      className="w-full"
                    >
                      <SelectValue placeholder="No calendar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No calendar</SelectItem>
                      {myCalendars.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="mt-1 text-xs text-text-tertiary">
                    Followers of that calendar will see this event in its
                    stream.
                  </p>
                </div>
              )}

              <div className="flex gap-2 mb-4">
                <Button
                  variant="ghost"
                  className="bg-surface rounded-xl px-4 py-3"
                  onClick={() => {
                    setVisibility(
                      visibility === "public" ? "private" : "public",
                    );
                    touchForm();
                  }}
                >
                  {visibility === "public" ? (
                    <Globe className="w-4 h-4" aria-hidden />
                  ) : (
                    <Lock className="w-4 h-4" aria-hidden />
                  )}
                  <span className="text-sm">
                    {visibility === "public" ? "Public" : "Private"}
                  </span>
                  <ChevronDown
                    className="w-4 h-4 text-text-tertiary"
                    aria-hidden
                  />
                </Button>
              </div>

              <EventOptionsCard
                isFree={isFree}
                requireApproval={requireApproval}
                capacity={capacity}
                onRequireApprovalChange={(v) => {
                  setRequireApproval(v);
                  touchForm();
                }}
                onOpenTicketing={() => setShowPriceModal(true)}
                onOpenCapacity={() => setShowCapacityModal(true)}
              />
            </section>
          )}

          {error && (
            <div
              ref={errorRef}
              className="mb-4 p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-3"
              role="alert"
            >
              <AlertCircle
                className="w-5 h-5 text-red-400 shrink-0 mt-0.5"
                aria-hidden
              />
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}
        </div>

        {/* Sticky wizard navigation — branded nyuchi-create-listing PublishBar,
          keeping the wizard's goNext/handleSubmit flow and server action. */}
        <PublishBar
          label={publishLabel}
          loading={submitting}
          disabled={submitting || uploading}
          onPublish={mode === "full" && step < 3 ? goNext : handleSubmit}
          secondary={
            <Button
              type="button"
              variant="ghost"
              onClick={goBack}
              disabled={submitting || uploading}
              className="rounded-full"
              aria-label={
                mode === "quick" || step === 1
                  ? "Cancel and go back"
                  : `Back to step ${step - 1}`
              }
            >
              <ChevronLeft className="w-4 h-4" aria-hidden />
              Back
            </Button>
          }
        />

        {/* Modals */}
        <DateTimeModal
          isOpen={showDateModal}
          onClose={() => {
            setShowDateModal(false);
            touchForm();
          }}
          eventDate={eventDate}
          setEventDate={setEventDate}
          startTime={startTime}
          setStartTime={setStartTime}
          endTime={endTime}
          setEndTime={setEndTime}
        />
        <LocationModal
          isOpen={showLocationModal}
          onClose={() => {
            setShowLocationModal(false);
            touchForm();
          }}
          isOnline={isOnline}
          setIsOnline={setIsOnline}
          meetingPlatform={meetingPlatform}
          setMeetingPlatform={setMeetingPlatform}
          meetingUrl={meetingUrl}
          setMeetingUrl={setMeetingUrl}
          addressSearch={addressSearch}
          setAddressSearch={setAddressSearch}
          venue={venue}
          setVenue={setVenue}
          address={address}
          setAddress={setAddress}
          selectedCity={selectedCity}
          setSelectedCity={setSelectedCity}
          cities={cities}
          selectedTimezone={selectedTimezone}
          setSelectedTimezone={setSelectedTimezone}
          placeId={placeId}
          setPlaceId={setPlaceId}
        />
        <CategoryModal
          isOpen={showCategoryModal}
          onClose={() => {
            setShowCategoryModal(false);
            touchForm();
          }}
          categories={categories}
          category={category}
          setCategory={setCategory}
          tags={tags}
          tagInput={tagInput}
          setTagInput={setTagInput}
          addTag={addTag}
          removeTag={removeTag}
        />
        <DescriptionModal
          isOpen={showDescriptionModal}
          onClose={() => {
            setShowDescriptionModal(false);
            touchForm();
          }}
          description={description}
          setDescription={setDescription}
          eventName={eventName}
          category={category}
          isOnline={isOnline}
        />
        <TicketingModal
          isOpen={showPriceModal}
          onClose={() => {
            setShowPriceModal(false);
            touchForm();
          }}
          isFree={isFree}
          setIsFree={setIsFree}
          ticketUrl={ticketUrl}
          setTicketUrl={setTicketUrl}
        />
        <CapacityModal
          isOpen={showCapacityModal}
          onClose={() => {
            setShowCapacityModal(false);
            touchForm();
          }}
          capacity={capacity}
          setCapacity={setCapacity}
        />
      </div>
    </div>
  );
}
