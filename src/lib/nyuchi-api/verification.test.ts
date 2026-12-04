import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { __resetTokenCache, asService } from "./client";
import {
  getEntityVerificationStatus,
  parseVerificationStatus,
  safeVerifyUrl,
} from "./verification";

const ENTITY = "6f1c2d3e-0000-4000-8000-000000000001";

function statusBody(overrides: Record<string, unknown> = {}) {
  return {
    subjects: [
      {
        subject: { type: "entity", id: ENTITY, name: "Harare Arts" },
        assurance: {
          level: 2,
          label: "documented",
          attestations: ["business"],
        },
        stage: "verified",
        case: null,
        next_step: null,
        updated_at: "2026-10-03T00:00:00Z",
        ...overrides,
      },
    ],
  };
}

describe("parseVerificationStatus", () => {
  it("reads the level, attestations and stage of the matching subject", () => {
    expect(parseVerificationStatus(statusBody(), ENTITY)).toEqual({
      level: 2,
      label: "documented",
      attestations: ["business"],
      stage: "verified",
      verified: true,
      nextStepUrl: null,
    });
  });

  it("treats level 0 with attestations as not verified (attestations are never levels)", () => {
    const parsed = parseVerificationStatus(
      statusBody({
        assurance: { level: 0, label: "none", attestations: ["community"] },
        stage: "none",
      }),
      ENTITY,
    );
    expect(parsed?.verified).toBe(false);
    expect(parsed?.attestations).toEqual(["community"]);
  });

  it("returns null for another subject or a malformed body, so callers fall back", () => {
    expect(parseVerificationStatus(statusBody(), "someone-else")).toBeNull();
    expect(parseVerificationStatus({}, ENTITY)).toBeNull();
    expect(parseVerificationStatus(null, ENTITY)).toBeNull();
    expect(
      parseVerificationStatus(statusBody({ assurance: {} }), ENTITY),
    ).toBeNull();
  });

  it("clamps the level and defaults an unknown stage to none", () => {
    const parsed = parseVerificationStatus(
      statusBody({
        assurance: { level: 9, label: "x", attestations: [] },
        stage: "bogus",
      }),
      ENTITY,
    );
    expect(parsed?.level).toBe(4);
    expect(parsed?.stage).toBe("none");
  });

  it("keeps only identity.mukoko.com https next-step links", () => {
    const ok = parseVerificationStatus(
      statusBody({
        next_step: {
          action: "business_registration",
          url: "https://identity.mukoko.com/verify?subject=entity:abc",
        },
      }),
      ENTITY,
    );
    expect(ok?.nextStepUrl).toBe(
      "https://identity.mukoko.com/verify?subject=entity:abc",
    );
    expect(safeVerifyUrl("https://evil.example/verify")).toBeNull();
    expect(safeVerifyUrl("http://identity.mukoko.com/verify")).toBeNull();
    expect(safeVerifyUrl("javascript:alert(1)")).toBeNull();
    expect(safeVerifyUrl(42)).toBeNull();
  });
});

describe("getEntityVerificationStatus", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    __resetTokenCache();
    fetchMock.mockReset();
    fetchMock.mockImplementation(
      async (url: string) =>
        new Response(
          JSON.stringify(
            String(url).endsWith("/v1/auth/token")
              ? { access_token: "machine-jwt", expires_in: 900 }
              : statusBody(),
          ),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NYUCHI_API_CLIENT_ID", "nyk_test");
    vi.stubEnv("NYUCHI_API_CLIENT_SECRET", "nys_test");
    vi.stubEnv("NYUCHI_API_URL", "https://api.example.test");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("reads the entity's public summary with the service token", async () => {
    const status = await getEntityVerificationStatus(asService(), ENTITY);
    expect(status?.verified).toBe(true);
    const [url, init] = fetchMock.mock.calls.at(-1)!;
    expect(String(url)).toBe(
      `https://api.example.test/v1/verification/status?subject=entity:${ENTITY}`,
    );
    expect((init.headers as Record<string, string>).authorization).toBe(
      "Bearer machine-jwt",
    );
  });
});
