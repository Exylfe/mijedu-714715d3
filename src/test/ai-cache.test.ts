import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  normalizeQuery,
  cacheKey,
  detectIntent,
  getCached,
  setCached,
  clearCache,
  type Intent,
} from "@/utils/aiCache";

const STORAGE_KEY = "mijedu_ai_cache_v1";

// Mock localStorage
const store: Record<string, string> = {};
beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, val: string) => { store[key] = val; }),
    removeItem: vi.fn((key: string) => { delete store[key]; }),
    clear: vi.fn(() => { for (const k in store) delete store[k]; }),
    get length() { return Object.keys(store).length; },
    key: vi.fn((i: number) => Object.keys(store)[i] ?? null),
  });
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const k in store) delete store[k];
});

describe("normalizeQuery", () => {
  it("lowercases and trims", () => {
    expect(normalizeQuery("  Hello World  ")).toBe("hello world");
  });

  it("collapses whitespace", () => {
    expect(normalizeQuery("a   b\tc\n d")).toBe("a b c d");
  });

  it("truncates to 100 chars", () => {
    const long = "x".repeat(200);
    expect(normalizeQuery(long).length).toBe(100);
  });
});

describe("cacheKey", () => {
  it("uses global scope by default", () => {
    expect(cacheKey("hello")).toBe("global::hello");
  });

  it("includes scope when provided", () => {
    expect(cacheKey("hello", "course_123")).toBe("course_123::hello");
  });
});

describe("detectIntent", () => {
  const cases: [string, Intent][] = [
    ["solve this equation", "homework_help"],
    ["homework due tomorrow", "homework_help"],
    ["prove this theorem", "homework_help"],
    ["find me a textbook on physics", "book_search"],
    ["what book by Chomsky?", "book_search"],
    ["exam revision tips", "exam_prep"],
    ["past paper questions", "exam_prep"],
    ["study techniques for exams", "study_tips"],
    ["memorize faster", "study_tips"],
    ["how was your day?", "general"],
    ["hello", "general"],
    ["", "general"],
  ];

  it.each(cases)("detects '%s' as %s", (query, expected) => {
    expect(detectIntent(query as string)).toBe(expected);
  });
});

describe("getCached / setCached", () => {
  it("returns null for cache miss", () => {
    expect(getCached("hello")).toBeNull();
  });

  it("returns cached entry within TTL", () => {
    setCached("hello", "world");
    const entry = getCached("hello");
    expect(entry).not.toBeNull();
    expect(entry!.answer).toBe("world");
  });

  it("returns null after TTL expires", () => {
    setCached("hello", "world");
    vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 1);
    expect(getCached("hello")).toBeNull();
  });

  it("evicts oldest entries when over MAX_ENTRIES", () => {
    // Fill to max (50) then add one more to trigger eviction
    for (let i = 0; i < 50; i++) {
      setCached(`query-${i}`, `answer-${i}`);
      vi.advanceTimersByTime(1000);
    }

    // Oldest should still exist at exactly MAX_ENTRIES
    expect(getCached("query-0")).not.toBeNull();

    // Add one more to cross the limit
    setCached("overflow", "overflow-answer");

    // Verify oldest is now evicted
    expect(getCached("query-0")).toBeNull();

    // Verify newest still present
    expect(getCached("overflow")).not.toBeNull();
  });

  it("does not cache answers shorter than 4 chars", () => {
    setCached("hi", "ok");
    expect(getCached("hi")).toBeNull();
  });

  it("auto-detects intent when not provided", () => {
    setCached("solve for x", "x = 42");
    expect(getCached("solve for x")!.intent).toBe("homework_help");
  });

  it("accepts explicit intent", () => {
    setCached("my query", "some answer", null, "book_search" as Intent);
    expect(getCached("my query")!.intent).toBe("book_search");
  });

  it("splits scope correctly", () => {
    setCached("math", "answer 1", "scope_a");
    setCached("math", "answer 2", "scope_b");
    expect(getCached("math", "scope_a")!.answer).toBe("answer 1");
    expect(getCached("math", "scope_b")!.answer).toBe("answer 2");
  });
});

describe("clearCache", () => {
  it("removes all cached entries", () => {
    setCached("hello", "world");
    clearCache();
    expect(getCached("hello")).toBeNull();
  });

  it("does not throw when cache is empty", () => {
    expect(() => clearCache()).not.toThrow();
  });
});
