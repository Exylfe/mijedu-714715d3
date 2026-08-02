import { describe, it, expect } from "vitest";
import { yearTier, yearLabel } from "@/lib/yearTier";

describe("yearTier", () => {
  it("returns Freshman for year 1", () => {
    const t = yearTier(1);
    expect(t.label).toBe("Freshman");
    expect(t.year).toBe(1);
  });

  it("returns Sophomore for year 2", () => {
    expect(yearTier(2).label).toBe("Sophomore");
  });

  it("returns Junior for year 3", () => {
    expect(yearTier(3).label).toBe("Junior");
  });

  it("returns Senior for year 4", () => {
    expect(yearTier(4).label).toBe("Senior");
  });

  it("clamps values below 1 to 1", () => {
    expect(yearTier(0).label).toBe("Freshman");
    expect(yearTier(-5).label).toBe("Freshman");
  });

  it("clamps values above 4 to 4", () => {
    expect(yearTier(5).label).toBe("Senior");
    expect(yearTier(99).label).toBe("Senior");
  });

  it("handles null input", () => {
    expect(yearTier(null).label).toBe("Freshman");
  });

  it("handles undefined input", () => {
    expect(yearTier(undefined).label).toBe("Freshman");
  });

  it("includes all style classes", () => {
    const t = yearTier(2);
    expect(t.badgeClass).toContain("tier-y2");
    expect(t.ringClass).toContain("tier-y2");
    expect(t.textClass).toContain("tier-y2");
    expect(t.gradientClass).toContain("tier-y2");
  });
});

describe("yearLabel", () => {
  it("returns Year 1 for 1", () => {
    expect(yearLabel(1)).toBe("Year 1");
  });

  it("returns Year 4+ for 4", () => {
    expect(yearLabel(4)).toBe("Year 4+");
  });

  it("returns Year 4+ for values above 4", () => {
    expect(yearLabel(6)).toBe("Year 4+");
  });

  it("returns empty string for null/undefined", () => {
    expect(yearLabel(null)).toBe("");
    expect(yearLabel(undefined)).toBe("");
  });
});
