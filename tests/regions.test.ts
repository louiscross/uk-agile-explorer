import { describe, expect, it } from "vitest";
import {
  REGION_CODES,
  getRegionMeta,
  isValidRegion,
  normalizePostcode,
  parseGspRegion,
} from "@/lib/regions";

describe("UK GSP regions", () => {
  it("lists all 14 valid region codes excluding I and O", () => {
    expect(REGION_CODES).toHaveLength(14);
    expect(isValidRegion("g")).toBe(true);
    expect(isValidRegion("I")).toBe(false);
    expect(isValidRegion("O")).toBe(false);
    expect(getRegionMeta("G").dno).toBe("SP Electricity North West");
    expect(getRegionMeta("C").name).toBe("London");
  });

  it("parses Octopus GSP group ids into region letters", () => {
    expect(parseGspRegion("_G")).toBe("G");
    expect(parseGspRegion("c")).toBe("C");
    expect(parseGspRegion("_Z")).toBeNull();
  });

  it("normalizes valid UK postcodes and rejects malformed strings", () => {
    expect(normalizePostcode("sw1a 1aa")).toBe("SW1A 1AA");
    expect(normalizePostcode("LA127AA")).toBe("LA12 7AA");
    expect(normalizePostcode("M11AE")).toBe("M1 1AE");
    expect(normalizePostcode("not-a-postcode")).toBeNull();
  });
});
