# Audit: host onboarding, event creation and management (2026-12)

**Question from the owner:** "the onboarding and event creation and management
needs a review and audit! Simplicity to create and allow more to be added after
creation."

**Context:** the live site has no events, circles or calendars. The bottleneck
is host supply: every step between "Host a gathering" and a published event
costs hosts.

**Method:** audited from code. A runtime pass with Playwright was attempted and
blocked in this sandbox: the request proxy (`src/proxy.ts`) answers "WorkOS
environment is not configured on this deployment" without WorkOS env, and the
in-memory MongoDB binary download (`fastdl.mongodb.org`) is refused by the
network proxy. The `.claude/skills/verify` and `db-seed-verify` skills AGENTS.md
mentions are not in the repo any more. Every claim below cites the file it
comes from; the "after" behaviour is covered by vitest (see the last section).

## Summary

|                                                 | Before                                                                                                | After                                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Screens to publish (signed in, name on account) | 3 wizard steps + 3 required modals (category, date & time, location) = **6**                          | **1**                                                                                        |
| Screens when the account has no name            | 7 (a separate name gate first)                                                                        | 1 (inline "Your name" field)                                                                 |
| Inputs a host must give                         | name, category, date, venue name, city (start/end prefilled) = **5**, plus 3 Continue/Publish presses | name, date, a "where" choice = **3**, plus 1 Publish press                                   |
| "Where" options                                 | a venue **and** one of the seeded cities, or online + link                                            | a place, an online link, or **To be announced**                                              |
| City required                                   | yes, even for a hand-typed venue                                                                      | no                                                                                           |
| After publishing                                | "Event published!" interstitial, then View event / My events                                          | the manage overview: "Your event is live" + optional "Make it better" checklist              |
| Add later                                       | cover, description, category, date, location, capacity, tickets, calendar                             | all of those **plus** theme, circle, visibility and approval; each linked from the checklist |

## 1. Landing to sign-in

Path: landing CTA "Host a gathering" (`src/app/home-landing.tsx`), header,
footer, my-events and discover all link to `/events/create`. The page is wrapped
in `AuthGuard` (`src/components/auth/auth-guard.tsx`), which pushes a
signed-out visitor to `/auth/hosted?return_to=/events/create`
(`src/app/auth/hosted/route.ts`, WorkOS hosted AuthKit). `/callback`
(`src/app/callback/route.ts`) provisions the person in `identity.persons` and
returns to `/events/create`.

- Required: a WorkOS sign-in or sign-up. Clicks: 1 CTA, then the WorkOS flow.
- Good: the deep link survives sign-in; `safeReturnTo` blocks open redirects.
- Friction: the guard is client-side, so a signed-out visitor sees a spinner,
  then a redirect. Acceptable.
- No forced onboarding: there is no profile, interests or entity step after
  sign-in. `NyuchiOnboardingStep` (`src/components/ui/nyuchi-onboarding-step.tsx`)
  was only used by the create page's name gate (below).

## 2. Onboarding, profile and entity steps

- **Name gate (before):** `src/app/events/create/page.tsx` replaced the whole
  form with "Before you create an event … We need your name" when the account
  had no name (`!user.name || user.name === "User"`). One extra screen.
  It exists for a real reason: `ensureHostEntityForPerson`
  (`src/lib/mongo/entities.ts`) names the host's default entity after the
  person at their first event and falls back to **"My gatherings"** forever.
- **After:** the gate is gone; a "Your name" field appears on the same create
  screen only for nameless accounts, and is saved (`updateMyProfile`) before
  `createEvent`, so the entity still gets the real name.
- **Entities (`/profile/entities`)** and profile edit are optional and never
  forced. Hosting as an organisation/family/community stays in "More options"
  (`host-mode-picker.tsx`); the default is "person".

## 3. `/events/create` (before)

`create-event-form.tsx`, a three-step wizard (`wizard-step-indicator.tsx`):

| Step           | Shown                                                                     | Blocking validation (`validateStep`)                         |
| -------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 1 About        | cover upload, theme selector, name, category row, description row         | name **and category**                                        |
| 2 When & where | date row (opens `DateTimeModal`), location row (opens `LocationModal`)    | date, end > start, **venue and city**, or online + valid URL |
| 3 Hosting      | host mode, calendar (if any), public/private, approval, tickets, capacity | capacity >= 1, ticket URL, entity picked for org/family      |

Findings:

1. **Category was forced** before the first publish, through a modal, though
   the server never required it (`createEventForPerson` accepts `null`).
2. **City was forced** for in-person events: `!venue || !selectedCity`. The
   city comes from the address autocomplete or a fixed grid of seeded cities in
   `LocationModal`; a hand-typed venue outside those cities could not be
   published. The server never required a city.
3. **No "to be announced":** a host who has a date but not a venue could not
   publish at all.
4. **Date needed a modal** (calendar + times), the venue a second modal, the
   category a third: six surfaces for a minimal event.
5. Cover and theme were the first thing on screen: decoration before content.
6. Cover upload failures are swallowed silently on create (the gradient is
   used instead). Fine as a fallback, but the host is not told.
7. Online events stored `meetingPlatform: "zoom"` by default even for a Meet
   or Teams link (the modal's default button).
8. Accessibility: the cover file input was `display: none` (`className="hidden"`)
   so the picker was unreachable by keyboard; the theme selector's three icon
   buttons had no accessible names; the red `*` used `text-red-500`.
9. After publishing, a success interstitial asked the host to choose between
   "View event" and "My events"; neither is the place to keep improving it.

## 4. The server action (`src/app/actions/events.ts`)

- Already lenient: only name and start date are required; end defaults to
  start + 1h; capacity null = unlimited; `isFree` true with no offers; a
  `coverGradient` is stored and the OG image is generated (`/api/og`) when
  there is no cover. Quick create needed no new server requirements.
- `description` was typed as required in `CreateEventActionInput`; now
  optional.
- A venue-less in-person event is now recorded as `mukoko.locationTba: true`
  (schema.org `Place` kept, attendance still offline). Mapped to
  `Event.locationTba`.
- New: `updateEvent` accepts `circleId` (only a circle the acting person owns,
  `isCircleOwnedBy`; validated before any write; `null` unlinks).

## 5. Managing the event

`/events/[id]/manage` (`manage/page.tsx`) and `/events/[id]/edit`
(`edit/edit-event-form.tsx`).

Fixed in this change:

- **Edit could not save a venue-less or city-less event** (the same
  venue-and-city rule as create), so a "to be announced" event would have been stuck.
  The edit form now uses the same `validateEssentials` and the same
  `WherePicker`.
- **Edit wrote the category fallback back as a category.** The mapper falls
  back to `schemaOrgType` ("SocialEvent") when no category was chosen; the edit
  form seeded its state from that and saved it. It now starts empty unless a
  category was actually chosen, and only sends category/keywords when changed.
- Edit could not change **theme, circle, visibility or approval**; it can now.
- Edit accepts `?focus=cover|description|category|location|date|capacity|tickets|theme|calendar|circle|visibility`
  and opens that editor (or scrolls to it).
- Manage: "Invite Guests" and "Send a Blast" were `onClick={() => {}}`; they
  now share the link and open the Blasts section.
- Manage: the **Require approval** switch defaulted to on and was local state
  only; it now reads the event's value and saves through `updateEvent`.
- Manage: an unlimited event showed **"cap 100"** (`|| 100`), and the
  `Progress` bar received a head count where it expects a percentage. Now
  "Unlimited", and the bar only renders with a real cap.
- Manage/OG: a venue-less event rendered "at , ." in descriptions; now
  "location to be announced".

Still open (not changed; listed for the owner):

- Manage **Settings**: "Clone Event", the custom URL "Update", the embed
  option buttons and the "Learn More" link do nothing.
- Manage **Registration**: "New Ticket Type", "Customize Email" do nothing;
  "Enable Waitlist" is local state; "Group Registration Off" and
  "Registration Open" are static.
- **Co-hosts:** there is no co-host UI. The data model has
  `hostEntityIds`, and `canManageEventAction` already honours it, but nothing
  writes it. The checklist does not offer co-hosts so it never links to a dead
  end.
- Error text uses `text-red-400` on light surfaces in several places; worth a
  contrast check against AAA.

## 6. After (what shipped)

**Quick create (default)** on `/events/create`, one screen:
name, date + start/end (inline native inputs, end follows start), and "Where is
it?" (In person / Online / To be announced). Publish. Everything else gets a
default: no category unless one can be guessed unambiguously from the title
against the live category catalogue (`inferCategoryId`), the first mineral
theme as a generated cover, unlimited capacity, free, public, no approval,
hosted as the person. The meeting platform is recognised from the link.

**More options** opens the full three-step wizard with everything typed so far;
"Fewer options" goes back. No feature was removed; the wizard's only change is
that category and city are no longer required and step 2 uses the same "Where
is it?" picker.

**After publishing** the host lands on `/events/:id/manage?published=1`:

- "Your event is live" with "View event page" and "Copy link".
- **Make it better**: an optional checklist (confirm the location if pending,
  cover photo, description, category, capacity or tickets, and, only for hosts
  who have them, calendar and circle). Each item links to
  `/events/:id/edit?focus=…`. It shows progress, says it is optional, can be
  hidden per event (remembered in localStorage), and disappears when all done.

Location internals were not touched: `LocationModal`, geocoding, country and
city data are unchanged. Only which location fields are required, and the
picker around the modal, changed.

## 7. Tests

- `src/lib/event-quick-create.test.ts`: essentials validation, end-time bump,
  category inference, platform detection.
- `src/lib/event-checklist.test.ts`: checklist items, links, done states.
- `src/app/actions/events.test.ts`: create with title + time only, TBA flag,
  enrich later, circle link authorisation.
- `src/app/events/create/create-event-form.test.tsx`: one-screen create, TBA
  and online publish, inline name, "More options" keeps values.
- `src/app/events/[id]/manage/make-it-better.test.tsx`: checklist rendering,
  hiding, persistence.

## 8. Owner decisions

1. Category inference from the title: keep, or always leave uncategorised
   until the host picks one?
2. Co-hosts: build the invite flow (writes `hostEntityIds`), or drop it from
   the roadmap?
3. The manage page's placeholder controls (clone, custom URL, ticket types,
   custom email, waitlist, embed): build or hide?
4. Should "to be announced" events be listed in Discover alongside confirmed
   ones, or ranked lower?
5. AGENTS.md still says "Target `staging`", while the repo is trunk-based on
   `main`. Also, `next dev` regenerates AGENTS.md (`agentRules`); consider
   `agentRules: false` in `next.config.ts`.

## 9. Follow-ups (owner approved)

- **Decision 3: hide.** The manage page no longer shows controls that do
  nothing. Hidden: Clone Event, the custom URL "Update", the Embed card, the
  referrals "Learn More" link, "Schedule Feedback Email", "Customize Email",
  the local-only waitlist switch, the guest list's Filter/Download icons and
  "Guests Shown", and the blasts "Manage Reminders"/"Configure Feedback".
  Wired: "New Ticket Type" is now "Edit tickets" (`/edit?focus=tickets`),
  the guests "Invite Guests" shares the link, and the blast box has a Send
  button. The waitlist already opens automatically when a capped event is
  full, and the capacity card says so. Covered by
  `src/app/events/[id]/manage/page.test.tsx`.
- **Error contrast.** Error text uses `text-error` (with `bg-error/10` and
  `border-error/*`), and the light `--error` is now `#701612` (9.1:1 on the
  base surface, 7.6:1 over a 10% tint). `src/__tests__/error-contrast.test.ts`
  pins both themes at 7:1.
- **Decision 5: done.** AGENTS.md, CONTRIBUTING.md and RELEASES.md describe
  the trunk-based flow on `main`, and `next.config.ts` sets
  `agentRules: false`.
