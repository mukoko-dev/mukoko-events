import { describe, it, expect } from "vitest";
import {
  COUNTRY_CODES,
  countryCodeFor,
  countryOptions,
  countryStoredName,
  viewerRegion,
} from "./countries";

describe("countries", () => {
  it("covers every ISO 3166-1 country, not only African ones", () => {
    expect(COUNTRY_CODES.length).toBeGreaterThanOrEqual(249);
    for (const code of ["ZW", "ZA", "GB", "JP", "US", "BR", "IN", "AU"]) {
      expect(COUNTRY_CODES).toContain(code);
    }
    expect(countryOptions()).toHaveLength(COUNTRY_CODES.length);
  });

  it("stores English names that match existing records", () => {
    expect(countryStoredName("ZW")).toBe("Zimbabwe");
    expect(countryStoredName("JP")).toBe("Japan");
  });

  it("maps stored names and codes back to a code, and keeps unknowns as null", () => {
    expect(countryCodeFor("Zimbabwe")).toBe("ZW");
    expect(countryCodeFor("united kingdom")).toBe("GB");
    expect(countryCodeFor("jp")).toBe("JP");
    expect(countryCodeFor("Atlantis")).toBeNull();
    expect(countryCodeFor("")).toBeNull();
  });

  it("derives the viewer's country from a locale, for any region", () => {
    expect(viewerRegion("en-GB")).toBe("GB");
    expect(viewerRegion("ja-JP")).toBe("JP");
    expect(viewerRegion("sn-ZW")).toBe("ZW");
    expect(viewerRegion("pt-BR")).toBe("BR");
    // A world-region code is not a country.
    expect(viewerRegion("en-001")).toBeNull();
    expect(viewerRegion("not a locale")).toBeNull();
  });
});
