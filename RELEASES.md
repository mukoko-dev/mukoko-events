# Releases

Mukoko Events uses **continuous deployment** with manual version tags for milestones. This document is both the running changelog and the release process.

## Changelog

### Unreleased

- **WorkOS org id on `entity.entities` uses the standard field name `workosOrgId`** (nyuchi/data-infra#179). Entities the WorkOS organization-membership mirror creates now carry `workosOrgId`, the name in the platform data model, instead of `workosOrganizationId`. The mirror finds an entity under either name, so entities written before this change keep working and are not duplicated, and nothing is rewritten here: the data-infra script copies the field on the existing documents. `entity.memberships.workosOrganizationId` is the model's own name for that collection and is unchanged.
- **Security: circle access rules are enforced on the server** (#164). `/circles/<id>` and every circle action now check the viewer's membership against the circle-type rules the Nyuchi API enforces. A secret circle is a 404 to anyone but its members and invitees. A private circle shows non-members its name, description and counts with "Request to join", and its posts, events, calendars and members are for members only. Posting, reacting, the circle chat and the removed-post archive check membership and role. Calendar and event pages link to a private or secret circle only for its members. Joining a private circle now sends a request instead of joining at once, and new posts in public and broadcast circles are public.
- **Discover lists public circles only.** Featured circles on `/discover` now show public and broadcast circles only. Private and secret circles are never listed, and neither is a circle with a missing or unknown type. The rule is checked in the Mongo query and again in the page. Each listed circle links to its public page, `/circles/<id>`.
- **Rebranded to Mukoko Events** (mukoko-dev/nhimbe#155). "Nhimbe" is retired as a brand, and the app is Mukoko Events at `events.mukoko.com`. Titles, metadata, OpenGraph, the web manifest, `llms.txt`, emails, signage and kiosk copy, and the header and footer wordmarks all say Mukoko Events. Event short links and QR codes now print the primary origin (`events.mukoko.com/e/<code>`) instead of `nhimbe.com/e/<code>`. `www.nhimbe.com` now 308s straight to `events.mukoko.com` with the path kept. The package is renamed `mukoko-events`. Storage keys, `.nh-*` classes and iCalendar UIDs keep their old names so saved state survives.
- Consolidated Nhimbe into a single full-stack app deployed on Vercel — retired the separate REST backend; the former `worker/` directory became the task-based **Mukoko Events MCP** server at `events.mukoko.com/mcp` (later extracted to its own repo — see below).
- Moved all data to **MongoDB** as the sole data store, read and written server-side (SSR-first, Server Actions).
- Standardised authentication on **WorkOS AuthKit** with the **hosted sign-in UI** (email code, password, MFA, passkeys, social — all dashboard-configured); removed the self-hosted sign-in/User-Management surface. Split the WorkOS domains correctly — `authenticate.nyuchi.com` (API) vs `identity.nyuchi.com` (hosted UI).
- Added **guaranteed user provisioning** — a WorkOS event webhook (`/api/webhooks/workos`) plus a callback upsert and lazy sync, all converging on the same idempotent `identity.persons` write.
- Routed AI features ("Shamwari") through a Cloudflare AI Gateway (Qwen + BGE) with Atlas Vector Search retrieval.
- Shipped the **mzizi 4.2.0** design refresh — washed heritage/experimental per-event themes (tanzanite `--primary`), density, cover-wash, meta-tiles, date-rail timeline, compact square calendar.
- Reworked the information architecture (NYU-24) — an auth-split home, a `/discover` **browse** surface, timeline as a **drill-down**, and the **Kraal → Circles** rename (308 redirects from `/kraal`).
- Added followable **calendars** (NYU-25) — `events.calendars` + `calendarFollows`, `/calendars/[slug]` pages and `/ics` feeds, featured calendars on discover, and host attach.
- Added **cross-product write-through** (NYU-26) — RSVP → `planner.reservations` and event update → `campfire.conversations` mirrors that run after the primary write and never throw.
- Extracted the admin dashboard into a **standalone app** (its own Vercel project) scoped to the **nyuchi WorkOS organization**; the public app now only redirects `/admin*`.
- Split the Mukoko Events MCP server and the Mukoko Events Admin app out of this repo into their own repos — **`nyuchi/mukoko-events-mcp`** (the former `worker/` directory plus its distribution surfaces: Claude Code plugin, marketplace, ChatGPT connector, consumer Agent Skills) and **`nyuchi/mukoko-events-admin`** (the former `admin/` app). Nhimbe is now the public app alone; the shared Mongo admin-read layer (`src/lib/mongo/admin.ts`) stays here for the admin app to consume, and `/admin*` still redirects via `ADMIN_URL`.

## Deployment

- **Preview** — every pull request gets an isolated preview deployment so changes can be reviewed in a running environment.
- **Production** — `main`, the only long-lived branch (trunk-based; `staging` was retired in #217). Pull requests target `main` and land as squash merges through the merge queue. Every merge to `main` deploys to production and is tagged as a release from its PR title.
- **Rollback** — previous deployments can be promoted again from the hosting dashboard if a release needs to be reverted.

Anything stack- or environment-specific (bindings, secrets, data ownership) is documented in **[CLAUDE.md](./CLAUDE.md)**, which is kept current as the architecture evolves.

## Versioning

We follow [Semantic Versioning](https://semver.org/):

- **MAJOR** (`X.0.0`) — breaking changes or major platform shifts
- **MINOR** (`0.X.0`) — new features, backwards-compatible
- **PATCH** (`0.0.X`) — bug fixes, security patches, documentation

## Cutting a release

1. Make sure `main` is stable and all CI checks pass.
2. Tag the release:

   ```bash
   git tag -a v1.0.0 -m "v1.0.0: Launch release"
   git push origin v1.0.0
   ```

3. Draft a GitHub Release from the tag, write the notes (format below), and publish.

### Release notes format

```markdown
## What's New
- Feature description (#PR)

## Bug Fixes
- Fix description (#PR)

## Security
- Security improvement (#PR)

## Infrastructure
- CI / deployment changes (#PR)

## Breaking Changes
- What changed and the steps to migrate
```

## Hotfix process

For a critical production issue:

1. Branch off `main` (`hotfix/<description>`) and open a PR into `main`.
2. Make the smallest change that fixes it.
3. Add a test that covers the fix.
4. Land it through the merge queue (squash).
5. Confirm the production deployment.
6. Check the release tag the merge created.

## Pre-release checklist

Before a major release:

- [ ] All CI checks passing
- [ ] Security review completed (no high-severity issues outstanding)
- [ ] Environment variables and secrets configured for production
- [ ] Cross-origin and rate-limit settings verified for production domains
- [ ] Health check responding
- [ ] Transactional email verified
- [ ] Payment webhooks configured
- [ ] DNS and custom domains in place
- [ ] Monitoring and alerting active
