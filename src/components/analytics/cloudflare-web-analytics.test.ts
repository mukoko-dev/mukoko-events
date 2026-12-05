import { describe, expect, it } from "vitest";
import { cloudflareAnalyticsToken } from "./cloudflare-web-analytics";

describe("cloudflareAnalyticsToken", () => {
  it("defaults to the events.mukoko.com site token", () => {
    expect(cloudflareAnalyticsToken(undefined)).toMatch(/^[a-f0-9]{32}$/);
  });
  it("can be switched off", () => {
    expect(cloudflareAnalyticsToken("off")).toBeNull();
    expect(cloudflareAnalyticsToken("")).toBeNull();
  });
  it("rejects anything that is not a token", () => {
    expect(cloudflareAnalyticsToken("<script>")).toBeNull();
  });
  it("accepts an override", () => {
    expect(cloudflareAnalyticsToken("0123456789abcdef0123456789abcdef")).toBe(
      "0123456789abcdef0123456789abcdef",
    );
  });
});
