import { beforeEach, describe, expect, it, vi } from "vitest";

// The programme of a draft or archived event is for its hosts only (#196).
vi.mock("server-only", () => ({}));

const getEventByIdOrSlug = vi.fn();
vi.mock("@/lib/mongo/events", () => ({
  getEventByIdOrSlug: (...a: unknown[]) => getEventByIdOrSlug(...a),
}));
const canManageEventAction = vi.fn();
vi.mock("@/app/actions/host-registrations", () => ({
  canManageEventAction: (...a: unknown[]) => canManageEventAction(...a),
}));

const programmeFind = vi.fn();
vi.mock("@/lib/mongo/databases", () => ({
  programmeItemsCollection: async () => ({
    find: (...a: unknown[]) => {
      programmeFind(...a);
      return {
        sort: () => ({
          toArray: async () => [
            { _id: "p1", eventId: "evt-1", name: "Opening", sequence: 1 },
          ],
        }),
      };
    },
  }),
  entitiesCollection: async () => ({
    find: () => ({ toArray: async () => [] }),
  }),
}));

import { listProgrammeItems } from "./programme";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("listProgrammeItems", () => {
  it("returns the programme of a public event", async () => {
    getEventByIdOrSlug.mockResolvedValue({ id: "evt-1" });
    const items = await listProgrammeItems("evt-1");
    expect(items.map((i) => i.name)).toEqual(["Opening"]);
    expect(getEventByIdOrSlug).toHaveBeenCalledWith("evt-1", {
      publicOnly: true,
    });
  });

  it("hides an unpublished event's programme from a non-host, without reading it", async () => {
    getEventByIdOrSlug.mockResolvedValue(null);
    canManageEventAction.mockResolvedValue(false);
    expect(await listProgrammeItems("evt-1")).toEqual([]);
    expect(programmeFind).not.toHaveBeenCalled();
  });

  it("shows an unpublished event's programme to its host", async () => {
    getEventByIdOrSlug.mockResolvedValue(null);
    canManageEventAction.mockResolvedValue(true);
    expect(await listProgrammeItems("evt-1")).toHaveLength(1);
  });

  it("rejects empty and oversized ids", async () => {
    expect(await listProgrammeItems("")).toEqual([]);
    expect(await listProgrammeItems("x".repeat(201))).toEqual([]);
    expect(getEventByIdOrSlug).not.toHaveBeenCalled();
  });
});
