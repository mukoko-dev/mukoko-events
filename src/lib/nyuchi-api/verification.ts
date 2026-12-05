import "server-only";

/**
 * Verification status on the Nyuchi API — the one verification pipeline every
 * app reads (mukoko-dev/nyuchi-identity#23 §2.4, mukoko-dev/mukoko-events#151).
 *
 * `GET /v1/verification/status?subject=entity:<uuid>` answers with a
 * `subjects[]` list. For an entity, an anonymous (service-token) caller gets the
 * public summary: entities and places are public, a person's level is not
 * (owner decision D11). Mukoko Events only READS this; it never writes
 * verification state.
 *
 * The assurance model replaces the legacy 0–4 `bundu.verificationTier` ladder:
 * `assurance.level` 0 none · 1 otp · 2 documented · 3 government · 4 licensed,
 * with `community` / `business` / `domain` as attestations beside the level,
 * never a level. "Verified" means a level is proven: `level >= 1`.
 */

import { seg, type NyuchiApi } from "./client";

/** Where the pipeline's deep links may point. Anything else is dropped. */
const VERIFY_HOSTS = new Set(["identity.mukoko.com"]);

export type VerificationStage =
  | "none"
  | "started"
  | "submitted"
  | "in_review"
  | "needs_more_info"
  | "verified"
  | "rejected"
  | "expired";

const STAGES: ReadonlySet<string> = new Set<VerificationStage>([
  "none",
  "started",
  "submitted",
  "in_review",
  "needs_more_info",
  "verified",
  "rejected",
  "expired",
]);

export interface VerificationStatus {
  /** Assurance level 0–4. */
  level: number;
  /** The API's label for the level (`none`, `otp`, `documented`, …). */
  label: string;
  /** Attestations held beside the level (`community`, `business`, `domain`). */
  attestations: string[];
  stage: VerificationStage;
  /** True only when a level is proven (`level >= 1`). */
  verified: boolean;
  /** The pipeline's `next_step.url` (identity.mukoko.com/verify), when offered. */
  nextStepUrl: string | null;
}

/** Keep a deep link only when it is https on the identity host. */
export function safeVerifyUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || !VERIFY_HOSTS.has(url.hostname))
      return null;
    return url.toString();
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Pick the subject with this id out of a status response and normalise it.
 * Returns null when the response does not carry that subject or is malformed,
 * so a caller can fall back rather than show a wrong badge.
 */
export function parseVerificationStatus(
  body: unknown,
  subjectId: string,
): VerificationStatus | null {
  const subjects = asRecord(body)?.subjects;
  if (!Array.isArray(subjects)) return null;
  const entry = subjects
    .map(asRecord)
    .find((s) => asRecord(s?.subject)?.id === subjectId);
  if (!entry) return null;

  const assurance = asRecord(entry.assurance);
  const rawLevel = assurance?.level;
  if (typeof rawLevel !== "number" || !Number.isFinite(rawLevel)) return null;
  const level = Math.min(4, Math.max(0, Math.floor(rawLevel)));
  const attestations = Array.isArray(assurance?.attestations)
    ? assurance.attestations.filter(
        (a): a is string => typeof a === "string" && a.length > 0,
      )
    : [];
  const stage = (
    typeof entry.stage === "string" && STAGES.has(entry.stage)
      ? entry.stage
      : "none"
  ) as VerificationStage;

  return {
    level,
    label: typeof assurance?.label === "string" ? assurance.label : "none",
    attestations,
    stage,
    verified: level >= 1,
    nextStepUrl: safeVerifyUrl(asRecord(entry.next_step)?.url),
  };
}

/** The public verification summary of an entity (an organiser / host). */
export async function getEntityVerificationStatus(
  api: NyuchiApi,
  entityId: string,
): Promise<VerificationStatus | null> {
  const body = await api.get(
    `/v1/verification/status?subject=entity:${seg(entityId)}`,
  );
  return parseVerificationStatus(body, entityId);
}
