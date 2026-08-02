import { describe, it, expect, vi, beforeEach } from "vitest";

const toastError = vi.fn();
const toastSuccess = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    removeChannel: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastError,
    success: toastSuccess,
  },
}));

describe("realtime helpers", () => {
  let mod: typeof import("@/lib/realtime");
  let supabase: { removeChannel: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    vi.clearAllMocks();
    // Force a fresh import to reset module-level state (lastDropToastAt, isInDropState)
    vi.resetModules();
    mod = await import("@/lib/realtime");
    supabase = (await import("@/integrations/supabase/client")).supabase as any;
  });

  describe("uniqueChannelName", () => {
    it("includes scope and random suffix", () => {
      const name = mod.uniqueChannelName("posts");
      expect(name).toMatch(/^posts-\d+-[a-z0-9]{6}$/);
    });

    it("produces different names on successive calls", () => {
      const a = mod.uniqueChannelName("x");
      const b = mod.uniqueChannelName("x");
      expect(a).not.toBe(b);
    });
  });

  describe("safeRemoveChannel", () => {
    it("calls supabase.removeChannel", () => {
      const channel = { topic: "test" } as any;
      mod.safeRemoveChannel(channel);
      expect(supabase.removeChannel).toHaveBeenCalledWith(channel);
    });

    it("does nothing for null/undefined", () => {
      mod.safeRemoveChannel(null);
      mod.safeRemoveChannel(undefined);
      expect(supabase.removeChannel).not.toHaveBeenCalled();
    });
  });

  describe("notifyConnectionDrop", () => {
    it("shows error toast", () => {
      mod.notifyConnectionDrop();
      expect(toastError).toHaveBeenCalledWith("Connection lost", {
        description: "Trying to reconnect…",
        id: "realtime-connection",
      });
    });

    it("accepts custom detail", () => {
      mod.notifyConnectionDrop("Custom detail");
      expect(toastError).toHaveBeenCalledWith("Connection lost", {
        description: "Custom detail",
        id: "realtime-connection",
      });
    });
  });

  describe("notifyConnectionRecovered", () => {
    it("does nothing if not in drop state", () => {
      mod.notifyConnectionRecovered();
      expect(toastSuccess).not.toHaveBeenCalled();
    });

    it("shows success toast after a drop", () => {
      mod.notifyConnectionDrop();
      mod.notifyConnectionRecovered();
      expect(toastSuccess).toHaveBeenCalledWith("Back online", {
        id: "realtime-connection",
      });
    });
  });

  describe("makeStatusHandler", () => {
    it("calls notifyConnectionRecovered on SUBSCRIBED", () => {
      mod.notifyConnectionDrop();
      const handler = mod.makeStatusHandler("test");
      handler("SUBSCRIBED");
      expect(toastSuccess).toHaveBeenCalled();
    });

    it("calls notifyConnectionDrop on CHANNEL_ERROR", () => {
      const handler = mod.makeStatusHandler("test");
      handler("CHANNEL_ERROR");
      expect(toastError).toHaveBeenCalledTimes(1);
    });

    it("calls notifyConnectionDrop on TIMED_OUT", () => {
      const handler = mod.makeStatusHandler("test");
      handler("TIMED_OUT");
      expect(toastError).toHaveBeenCalledTimes(1);
    });

    it("does NOT show toast on CLOSED status", () => {
      const handler = mod.makeStatusHandler("test");
      handler("CLOSED");
      expect(toastError).not.toHaveBeenCalled();
    });
  });
});
