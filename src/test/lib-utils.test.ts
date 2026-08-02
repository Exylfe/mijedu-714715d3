import { describe, it, expect } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("joins class names", () => {
    expect(cn("a", "b")).toBe("a b");
  });

  it("handles conditional classes", () => {
    const falsy = false;
    expect(cn("base", falsy && "hidden", "visible")).toBe("base visible");
  });

  it("merges Tailwind conflicts (last wins)", () => {
    expect(cn("px-4", "px-6")).toBe("px-6");
  });

  it("handles empty input", () => {
    expect(cn()).toBe("");
  });

  it("filters falsy values", () => {
    expect(cn("a", undefined, null, "", "b")).toBe("a b");
  });
});
