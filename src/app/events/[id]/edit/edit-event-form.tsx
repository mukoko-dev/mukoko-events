"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Pencil, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { NyuchiMetaTile } from "@/components/ui/nyuchi-meta-tile";
import { EventThemeWrapper } from "../event-theme-wrapper";
import { EventManageShell } from "../event-manage-shell";
import { CoverImageUpload } from "../../create/cover-image-upload";
import { ThemeSelector } from "../../create/theme-selector";
import { WherePicker } from "../../create/where-picker";
import { Switch } from "@/components/ui/switch";
import { mineralThemes, mineralThemeIds } from "@/lib/themes";
import {
  validateEssentials,
  meetingPlatformFromUrl,
  type LocationMode,
} from "@/lib/event-quick-create";
import { hasChosenCategory, type EditFocus } from "@/lib/event-checklist";
import { DateTimeModal } from "@/components/modals/date-time-modal";
import { LocationModal } from "@/components/modals/location-modal";
import { CategoryModal } from "@/components/modals/category-modal";
import { DescriptionModal } from "@/components/modals/description-modal";
import { TicketingModal } from "@/components/modals/ticketing-modal";
import { CapacityModal } from "@/components/modals/capacity-modal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getCategoriesAction, getCitiesAction } from "@/app/actions/discovery";
import {
  getMyCalendarsAction,
  getMyCirclesAction,
  type MyCalendarSummary,
} from "@/app/actions/calendars";
import { updateEvent, type UpdateEventInput } from "@/app/actions/events";
import { uploadMedia, getMediaUrl, type Category, type Event } from "@/lib/api";
import { isHttpUrl } from "@/lib/security/request";
import { normaliseCity } from "@/lib/event-location";
import {
  zonedTimeToUtcIso,
  resolveEventTimezone,
  timezoneLabel,
} from "@/lib/timezone";
import { useToast } from "@/hooks/use-toast";

type OwnedCircle = Awaited<ReturnType<typeof getMyCirclesAction>>[number];

const themeList = mineralThemeIds.map((id) => ({
  id,
  name: mineralThemes[id].name,
  gradient: mineralThemes[id].gradient,
}));

interface EditEventFormProps {
  event: Event;
  /** Open this editor on arrival (from the "Make it better" checklist). */
  focus?: EditFocus | null;
}

function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toLocalTimeString(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Edit an existing event. Deliberately NOT the create-event wizard — no
 * steps, no host-mode picks (who's hosting isn't something you "edit"). Laid
 * out like the event-detail page itself (same meta-tile rows, same theme
 * wash) with each field made editable in place, tapping into the same
 * ResponsiveModal field editors the create wizard uses (Date & time,
 * Location, Category, Description, Capacity, Ticketing) since those are
 * self-contained editors, not wizard steps. Calendar attach IS editable here
 * (unlike host mode) — moving an event onto/off a calendar after publishing
 * is a normal curation action, not a re-hosting one.
 */
export function EditEventForm({ event, focus = null }: EditEventFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const errorRef = useRef<HTMLDivElement>(null);

  const initialStart = new Date(event.startDate);
  const initialEnd = event.endDate
    ? new Date(event.endDate)
    : new Date(initialStart.getTime() + 60 * 60 * 1000);
  const wasOnline = event.eventAttendanceMode === "OnlineEventAttendanceMode";

  const [name, setName] = useState(event.name);
  const [description, setDescription] = useState(event.description);

  const [coverImage, setCoverImage] = useState<string | null>(
    event.image ?? null,
  );
  const [coverImageFile, setCoverImageFile] = useState<File | null>(null);
  const [coverImageRemoved, setCoverImageRemoved] = useState(false);

  const [eventDate, setEventDate] = useState(toLocalDateString(initialStart));
  const [startTime, setStartTime] = useState(toLocalTimeString(initialStart));
  const [endTime, setEndTime] = useState(toLocalTimeString(initialEnd));

  // `event.category` falls back to the schema.org type when none was chosen;
  // start empty then, so saving never persists that fallback as a category.
  const initialCategory = hasChosenCategory(event) ? event.category : "";
  const initialTags = event.keywords.filter((k) => k !== initialCategory);
  const [category, setCategory] = useState(initialCategory);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [tagInput, setTagInput] = useState("");

  const initialLocationMode: LocationMode = wasOnline
    ? "online"
    : event.location.name?.trim()
      ? "venue"
      : "tba";
  const [locationMode, setLocationMode] =
    useState<LocationMode>(initialLocationMode);
  const isOnline = locationMode === "online";
  const setIsOnline = (online: boolean) =>
    setLocationMode(online ? "online" : "venue");
  const [meetingUrl, setMeetingUrl] = useState(event.meetingUrl ?? "");
  const [meetingPlatform, setMeetingPlatform] = useState<
    "zoom" | "google_meet" | "teams" | "other"
  >(
    (event.meetingPlatform as
      | "zoom"
      | "google_meet"
      | "teams"
      | "other"
      | undefined) || "zoom",
  );
  const [venue, setVenue] = useState(wasOnline ? "" : event.location.name);
  const [address, setAddress] = useState(
    wasOnline ? "" : (event.location.streetAddress ?? ""),
  );
  const [addressSearch, setAddressSearch] = useState("");
  const [selectedCity, setSelectedCity] = useState<{
    addressLocality: string;
    addressCountry: string;
  } | null>(
    !wasOnline && event.location.addressLocality
      ? {
          addressLocality: event.location.addressLocality,
          addressCountry: event.location.addressCountry,
        }
      : null,
  );
  const [selectedTimezone, setSelectedTimezone] = useState<string | null>(
    !wasOnline ? (event.timezone ?? null) : null,
  );
  const [placeId, setPlaceId] = useState<string | null>(
    !wasOnline ? (event.placeId ?? null) : null,
  );

  const [capacity, setCapacity] = useState<number | null>(
    event.maximumAttendeeCapacity ?? null,
  );
  const [isFree, setIsFree] = useState(!event.offers?.url);
  const [ticketUrl, setTicketUrl] = useState(event.offers?.url ?? "");

  const [categories, setCategories] = useState<Category[]>([]);
  const [cities, setCities] = useState<
    { addressLocality: string; addressCountry: string }[]
  >([]);
  const [calendarId, setCalendarId] = useState<string | null>(
    event.calendarId ?? null,
  );
  const [myCalendars, setMyCalendars] = useState<MyCalendarSummary[]>([]);
  const [circleId, setCircleId] = useState<string | null>(
    event.eventCircleId ?? null,
  );
  const [myCircles, setMyCircles] = useState<OwnedCircle[]>([]);

  // Theme: the gradient chosen at creation, when it is one of ours.
  const initialThemeIndex = themeList.findIndex(
    (t) => t.gradient === event.coverGradient,
  );
  const [themeIndex, setThemeIndex] = useState(Math.max(0, initialThemeIndex));
  const [themeChanged, setThemeChanged] = useState(false);

  const [visibility, setVisibility] = useState<"public" | "private">(
    event.visibility ?? "public",
  );
  const [requiresApproval, setRequiresApproval] = useState(
    event.requiresApproval ?? false,
  );

  useEffect(() => {
    let cancelled = false;
    getCategoriesAction().then(
      (c) => !cancelled && c.length > 0 && setCategories(c),
    );
    getCitiesAction().then((c) => !cancelled && c.length > 0 && setCities(c));
    getMyCalendarsAction().then((c) => !cancelled && setMyCalendars(c));
    getMyCirclesAction()
      .then((c) => !cancelled && setMyCircles(c))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const [showDescriptionModal, setShowDescriptionModal] = useState(false);
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showDateModal, setShowDateModal] = useState(false);
  const effectiveTimezone = resolveEventTimezone(isOnline, selectedTimezone);
  const tzLabel = timezoneLabel(effectiveTimezone);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showCapacityModal, setShowCapacityModal] = useState(false);
  const [showTicketingModal, setShowTicketingModal] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Arriving from the checklist: open that editor (modal sections) or bring
  // the inline section into view. Runs once, on mount.
  useEffect(() => {
    if (!focus) return;
    const openers: Partial<Record<EditFocus, () => void>> = {
      description: () => setShowDescriptionModal(true),
      category: () => setShowCategoryModal(true),
      location:
        initialLocationMode === "venue" || initialLocationMode === "tba"
          ? () => setShowLocationModal(true)
          : undefined,
      date: () => setShowDateModal(true),
      capacity: () => setShowCapacityModal(true),
      tickets: () => setShowTicketingModal(true),
    };
    const open = openers[focus];
    if (open) {
      open();
      return;
    }
    document
      .getElementById(`edit-section-${focus}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addTag = () => {
    const t = tagInput.trim().toLowerCase();
    if (t && !tags.includes(t)) {
      setTags([...tags, t]);
      setTagInput("");
    }
  };
  const removeTag = (tag: string) => setTags(tags.filter((t) => t !== tag));

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be less than 5MB");
      return;
    }
    setCoverImageFile(file);
    setCoverImageRemoved(false);
    const reader = new FileReader();
    reader.onload = (ev) => setCoverImage(ev.target?.result as string);
    reader.readAsDataURL(file);
  };

  const removeCoverImage = () => {
    setCoverImage(null);
    setCoverImageFile(null);
    setCoverImageRemoved(true);
  };

  const categoryLabel =
    categories.find((c) => c.id === category)?.name ||
    category ||
    "Choose a category";

  const validate = (): string | null => {
    // Same essentials as create: a place, an online link, or "to be
    // announced" are all valid; a city is no longer required.
    const essentials = validateEssentials({
      name,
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
    if (capacity !== null && capacity < 1)
      return "Capacity must be at least 1 attendee";
    if (!isFree && ticketUrl.trim() && !isHttpUrl(ticketUrl.trim()))
      return "Please enter a valid ticket URL";
    return null;
  };

  const handleSave = async () => {
    const v = validate();
    if (v) {
      setError(v);
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let uploadedImage: string | null | undefined;
      if (coverImageFile) {
        const uploadResult = await uploadMedia(coverImageFile);
        uploadedImage = getMediaUrl(uploadResult.key);
      } else if (coverImageRemoved) {
        uploadedImage = null;
      }

      const isoStart = zonedTimeToUtcIso(
        eventDate,
        startTime,
        effectiveTimezone,
      );
      const isoEnd = zonedTimeToUtcIso(eventDate, endTime, effectiveTimezone);

      const atVenue = locationMode === "venue";
      const categoryChanged =
        category !== initialCategory ||
        tags.length !== initialTags.length ||
        tags.some((t, i) => t !== initialTags[i]);
      const patch: UpdateEventInput = {
        name: name.trim(),
        description: description.trim(),
        startDate: isoStart,
        endDate: isoEnd,
        ...(categoryChanged
          ? { category: category || null, keywords: tags }
          : {}),
        ...(uploadedImage !== undefined ? { image: uploadedImage } : {}),
        ...(themeChanged
          ? { coverGradient: themeList[themeIndex].gradient }
          : {}),
        maximumAttendeeCapacity: capacity,
        isFree,
        ticketUrl: !isFree && ticketUrl.trim() ? ticketUrl.trim() : null,
        visibility,
        requiresApproval,
        isOnline,
        venue: atVenue ? venue.trim() : "",
        streetAddress: atVenue ? address.trim() : "",
        placeId: atVenue ? placeId : null,
        calendarId,
        // Only send the circle when it changed, so an untouched form never
        // rewrites a link the picker could not load.
        ...(circleId !== (event.eventCircleId ?? null) ? { circleId } : {}),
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
      };
      await updateEvent(event.id, patch);

      toast.success("Event updated");
      router.push(`/events/${event.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update event");
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <EventManageShell
      eventId={event.id}
      eventName={event.name}
      activeKey="edit"
    >
      <EventThemeWrapper
        coverGradient={event.coverGradient}
        themeId={event.themeId}
      >
        <div className="max-w-250 mx-auto px-4 sm:px-6 py-6 sm:py-10">
          <div className="flex items-center justify-between mb-6">
            <Link
              href={`/events/${event.id}`}
              className="inline-flex items-center gap-2 text-sm font-medium text-foreground/60 hover:text-foreground h-10 px-3 -ml-3 rounded-xl hover:bg-surface transition-colors"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
              Cancel
            </Link>
            <Button
              onClick={handleSave}
              disabled={submitting}
              className="rounded-full"
            >
              {submitting ? "Saving…" : "Save changes"}
            </Button>
          </div>

          {error && (
            <div
              ref={errorRef}
              className="mb-6 flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400"
            >
              <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          <div id="edit-section-cover">
            <CoverImageUpload
              coverImage={coverImage}
              gradient={
                themeChanged
                  ? themeList[themeIndex].gradient
                  : event.coverGradient || "var(--event-primary)"
              }
              onImageUpload={handleImageUpload}
              onRemoveImage={removeCoverImage}
            />
          </div>

          {!coverImage && (
            <div id="edit-section-theme">
              <ThemeSelector
                themes={themeList}
                selectedIndex={themeIndex}
                onSelect={(i) => {
                  setThemeIndex(i);
                  setThemeChanged(true);
                }}
              />
            </div>
          )}

          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Event name"
            className="!text-2xl sm:!text-3xl font-serif font-bold h-auto py-3 px-4 mb-4 rounded-2xl border-0"
            style={{ backgroundColor: "var(--event-surface)" }}
          />

          <button
            type="button"
            onClick={() => setShowCategoryModal(true)}
            className="inline-flex items-center gap-1.5 mb-5 sm:mb-6 rounded-full px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: "var(--event-surface)",
              color: "var(--event-primary)",
            }}
          >
            {categoryLabel}
            <Pencil className="w-3 h-3" aria-hidden />
          </button>

          <button
            type="button"
            onClick={() => setShowDateModal(true)}
            className="block w-full text-left mb-4"
          >
            <NyuchiMetaTile
              date={{
                month: new Date(`${eventDate}T00:00:00`).toLocaleDateString(
                  "en-GB",
                  { month: "short" },
                ),
                day: new Date(`${eventDate}T00:00:00`).getDate(),
              }}
              primary={new Date(`${eventDate}T00:00:00`).toLocaleDateString(
                "en-GB",
                {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                },
              )}
              secondary={`${startTime} – ${endTime} ${tzLabel}`}
              trailing={
                <Pencil className="w-4 h-4 text-muted-foreground" aria-hidden />
              }
            />
          </button>

          <div id="edit-section-location" className="mb-6 sm:mb-8">
            <WherePicker
              mode={locationMode}
              onModeChange={(m) => {
                setLocationMode(m);
                if (m === "venue" && !venue) setShowLocationModal(true);
              }}
              venue={venue}
              venueDetail={
                selectedCity
                  ? `${selectedCity.addressLocality}, ${selectedCity.addressCountry}`
                  : address
              }
              onChooseVenue={() => setShowLocationModal(true)}
              meetingUrl={meetingUrl}
              onMeetingUrlChange={setMeetingUrl}
            />
          </div>

          {myCircles.length > 0 && (
            <div id="edit-section-circle" className="mb-6 sm:mb-8">
              <label
                htmlFor="edit-event-circle"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                Circle <span className="text-text-secondary">(optional)</span>
              </label>
              <Select
                value={circleId ?? "none"}
                onValueChange={(v) => setCircleId(v === "none" ? null : v)}
              >
                <SelectTrigger id="edit-event-circle" className="w-full">
                  <SelectValue placeholder="No circle" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No circle</SelectItem>
                  {myCircles.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1 text-sm text-text-secondary">
                The event shows on that circle&apos;s page.
              </p>
            </div>
          )}

          {myCalendars.length > 0 && (
            <div id="edit-section-calendar" className="mb-6 sm:mb-8">
              <label
                htmlFor="edit-event-calendar"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                Calendar <span className="text-text-tertiary">(optional)</span>
              </label>
              <Select
                value={calendarId ?? "none"}
                onValueChange={(v) => setCalendarId(v === "none" ? null : v)}
              >
                <SelectTrigger id="edit-event-calendar" className="w-full">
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
            </div>
          )}

          <div className="mb-8">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-bold">About This Event</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowDescriptionModal(true)}
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden />
                Edit
              </Button>
            </div>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={6}
              placeholder="Tell people what to expect…"
              className="text-[15px] leading-relaxed"
            />
          </div>

          <Card
            id="edit-section-visibility"
            className="border-0 mb-4"
            style={{ backgroundColor: "var(--event-surface)" }}
          >
            <CardContent className="p-0 divide-y divide-elevated">
              <label
                htmlFor="edit-event-public"
                className="w-full px-4 py-3.5 flex items-center gap-3 cursor-pointer"
              >
                <span className="flex-1">
                  <span className="block font-medium">Public</span>
                  <span className="block text-sm text-text-secondary">
                    Listed in Discover. Off: only people with the link.
                  </span>
                </span>
                <Switch
                  id="edit-event-public"
                  checked={visibility === "public"}
                  onCheckedChange={(on) =>
                    setVisibility(on ? "public" : "private")
                  }
                />
              </label>
              <label
                htmlFor="edit-event-approval"
                className="w-full px-4 py-3.5 flex items-center gap-3 cursor-pointer"
              >
                <span className="flex-1">
                  <span className="block font-medium">Require approval</span>
                  <span className="block text-sm text-text-secondary">
                    Approve each registration yourself.
                  </span>
                </span>
                <Switch
                  id="edit-event-approval"
                  checked={requiresApproval}
                  onCheckedChange={setRequiresApproval}
                />
              </label>
            </CardContent>
          </Card>

          <Card
            id="edit-section-capacity"
            className="border-0 mb-8"
            style={{ backgroundColor: "var(--event-surface)" }}
          >
            <CardContent className="p-0 divide-y divide-elevated">
              <button
                type="button"
                onClick={() => setShowCapacityModal(true)}
                className="w-full px-4 py-3.5 flex items-center gap-3 hover:bg-elevated/50 transition-colors text-left"
              >
                <span className="flex-1 font-medium">Capacity</span>
                <span className="text-muted-foreground text-sm">
                  {capacity || "Unlimited"}
                </span>
                <Pencil className="w-4 h-4 text-muted-foreground" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setShowTicketingModal(true)}
                className="w-full px-4 py-3.5 flex items-center gap-3 hover:bg-elevated/50 transition-colors text-left"
              >
                <span className="flex-1 font-medium">Ticketing</span>
                <span className="text-muted-foreground text-sm">
                  {isFree ? "Free" : "Paid (external)"}
                </span>
                <Pencil className="w-4 h-4 text-muted-foreground" aria-hidden />
              </button>
            </CardContent>
          </Card>
        </div>

        <DateTimeModal
          isOpen={showDateModal}
          onClose={() => setShowDateModal(false)}
          eventDate={eventDate}
          setEventDate={setEventDate}
          startTime={startTime}
          setStartTime={setStartTime}
          endTime={endTime}
          setEndTime={setEndTime}
        />
        <LocationModal
          isOpen={showLocationModal}
          onClose={() => setShowLocationModal(false)}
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
          placeId={placeId}
          setPlaceId={setPlaceId}
          cities={cities}
          selectedTimezone={selectedTimezone}
          setSelectedTimezone={setSelectedTimezone}
        />
        <CategoryModal
          isOpen={showCategoryModal}
          onClose={() => setShowCategoryModal(false)}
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
          onClose={() => setShowDescriptionModal(false)}
          description={description}
          setDescription={setDescription}
          eventName={name}
          category={category}
          isOnline={isOnline}
        />
        <CapacityModal
          isOpen={showCapacityModal}
          onClose={() => setShowCapacityModal(false)}
          capacity={capacity}
          setCapacity={setCapacity}
        />
        <TicketingModal
          isOpen={showTicketingModal}
          onClose={() => setShowTicketingModal(false)}
          isFree={isFree}
          setIsFree={setIsFree}
          ticketUrl={ticketUrl}
          setTicketUrl={setTicketUrl}
        />
      </EventThemeWrapper>
    </EventManageShell>
  );
}
