import { describe, it, expect, vi } from "vitest";
import { fetchWithBackoff, backoffFetch } from "@/utils/fetchWithBackoff";

// Use real timers — small baseMs keeps tests fast
describe("fetchWithBackoff", () => {
  it("resolves on first try", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(fetchWithBackoff(fn)).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on retryable errors and succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce({ status: 503 })
      .mockRejectedValueOnce({ status: 429 })
      .mockResolvedValue("ok");

    await expect(
      fetchWithBackoff(fn, { retries: 3, baseMs: 1, maxMs: 5 })
    ).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(3);
  }, 10000);

  it("throws on non-retryable errors (4xx except 429)", async () => {
    const err = { status: 404 };
    const fn = vi.fn().mockRejectedValue(err);
    await expect(fetchWithBackoff(fn, { retries: 3, baseMs: 1 })).rejects.toEqual(err);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("throws on network errors after exhausting retries", async () => {
    const err = new TypeError("failed to fetch");
    const fn = vi.fn().mockRejectedValue(err);
    await expect(
      fetchWithBackoff(fn, { retries: 2, baseMs: 1, maxMs: 5 })
    ).rejects.toThrow("failed to fetch");
    expect(fn).toHaveBeenCalledTimes(2);
  }, 10000);

  it("calls onRetry between attempts", async () => {
    const onRetry = vi.fn();
    const fn = vi.fn().mockRejectedValueOnce({ status: 500 }).mockResolvedValue("ok");
    await expect(
      fetchWithBackoff(fn, { retries: 2, baseMs: 1, maxMs: 5, onRetry })
    ).resolves.toBe("ok");
    expect(onRetry).toHaveBeenCalledWith(1, { status: 500 });
  }, 10000);
});

describe("backoffFetch", () => {
  it("throws on 5xx HTTP response", async () => {
    const mockFetch = vi.spyOn(globalThis, "fetch").mockImplementation(
      () => Promise.resolve(new Response(null, { status: 500 }))
    );
    const promise = backoffFetch("https://example.com/api", undefined, { retries: 1, baseMs: 1, maxMs: 5 });
    await expect(promise).rejects.toThrow("HTTP 500");
    mockFetch.mockRestore();
  }, 10000);

  it("succeeds on first try for 2xx", async () => {
    const mockFetch = vi.spyOn(globalThis, "fetch").mockImplementation(
      () => Promise.resolve(new Response("ok", { status: 200 }))
    );
    const resp = await backoffFetch("https://example.com/api", undefined, { retries: 1, baseMs: 1 });
    expect(resp.status).toBe(200);
    mockFetch.mockRestore();
  });
});
