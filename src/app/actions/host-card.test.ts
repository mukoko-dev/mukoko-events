import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const entityDoc: Record<string, unknown> = {};

vi.mock("@/lib/mongo/databases", () => ({
  eventsCollection: async () => ({
    findOne: async () => ({ primaryHostEntityId: "ent-1" }),
    countDocuments: async () => 0,
  }),
  entitiesCollection: async () => ({
    findOne: async () => ({ ...entityDoc }),
  }),
  entityMembershipsCollection: async () => ({ findOne: async () => null }),
  personsCollection: async () => ({ findOne: async () => null }),
}));

const getStatus = vi.fn();
vi.mock("@/lib/nyuchi-api/verification", () => ({
  getEntityVerificationStatus: (...args: unknown[]) => getStatus(...args),
}));

import { getEventHostCard } from "./host-card";

function setEntity(bundu: Record<string, unknown> | undefined) {
  for (const k of Object.keys(entityDoc)) delete entityDoc[k];
  Object.assign(entityDoc, {
    _id: "ent-1",
    name: "Harare Arts",
    entityType: "organization",
    bundu,
  });
}

describe("getEventHostCard verification (#151)", () => {
  beforeEach(() => {
    getStatus.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("without the Nyuchi API key", () => {
    beforeEach(() => {
      vi.stubEnv("NYUCHI_API_CLIENT_ID", "");
      vi.stubEnv("NYUCHI_API_CLIENT_SECRET", "");
    });

    it("does not show a community-only tier (1) as verified, matching the entity lists", async () => {
      setEntity({ verificationTier: 1 });
      const card = await getEventHostCard("evt-1");
      expect(card?.host.verificationStatus).toBeNull();
      expect(getStatus).not.toHaveBeenCalled();
    });

    it("shows tier 2+ as verified", async () => {
      setEntity({ verificationTier: 2 });
      const card = await getEventHostCard("evt-1");
      expect(card?.host.verificationStatus).toBe("verified");
    });
  });

  describe("with the Nyuchi API key", () => {
    beforeEach(() => {
      vi.stubEnv("NYUCHI_API_CLIENT_ID", "nyk_test");
      vi.stubEnv("NYUCHI_API_CLIENT_SECRET", "nys_test");
    });

    it("lets the pipeline status decide over the legacy tier", async () => {
      setEntity({ verificationTier: 4 });
      getStatus.mockResolvedValue({ verified: false });
      const card = await getEventHostCard("evt-1");
      expect(card?.host.verificationStatus).toBeNull();
      expect(getStatus).toHaveBeenCalledWith(expect.anything(), "ent-1");
    });

    it("shows verified when the pipeline proves a level", async () => {
      setEntity(undefined);
      getStatus.mockResolvedValue({ verified: true });
      const card = await getEventHostCard("evt-1");
      expect(card?.host.verificationStatus).toBe("verified");
    });

    it("falls back to the legacy tier when the pipeline fails or has no answer", async () => {
      const spy = vi.spyOn(console, "error").mockImplementation(() => {});
      setEntity({ verificationTier: 3 });
      getStatus.mockRejectedValue(new Error("down"));
      expect((await getEventHostCard("evt-1"))?.host.verificationStatus).toBe(
        "verified",
      );
      getStatus.mockResolvedValue(null);
      expect((await getEventHostCard("evt-1"))?.host.verificationStatus).toBe(
        "verified",
      );
      spy.mockRestore();
    });
  });
});
