import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const DISMISS_KEY = "mijedu-pwa-dismissed";
const DISMISS_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const PWAInstallPrompt = () => {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Skip on Capacitor native or already-installed standalone
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      // iOS Safari
      (window.navigator as any).standalone === true;
    const isNative =
      window.location.protocol === "capacitor:" || window.location.protocol === "file:";
    if (isStandalone || isNative) return;

    // Respect prior dismissal
    try {
      const raw = localStorage.getItem(DISMISS_KEY);
      if (raw) {
        const ts = parseInt(raw, 10);
        if (!Number.isNaN(ts) && Date.now() - ts < DISMISS_TTL_MS) return;
      }
    } catch {
      /* ignore */
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!evt) return;
    try {
      await evt.prompt();
      await evt.userChoice;
    } catch {
      /* ignore */
    } finally {
      setVisible(false);
      setEvt(null);
    }
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
    setVisible(false);
  };

  if (!visible || !evt) return null;

  return (
    <div
      className="fixed left-1/2 z-[60] -translate-x-1/2 px-3 w-full max-w-md"
      style={{ top: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
      role="dialog"
      aria-label="Install Mijedu AI"
    >
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-background/95 backdrop-blur shadow-lg p-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 text-white shrink-0">
          <Download className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground leading-tight">Install Mijedu AI</p>
          <p className="text-xs text-muted-foreground leading-tight">Fast access from your home screen.</p>
        </div>
        <Button
          size="sm"
          onClick={handleInstall}
          className="bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:opacity-90 h-9"
        >
          Install
        </Button>
        <button
          onClick={handleDismiss}
          aria-label="Dismiss"
          className="h-9 w-9 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export default PWAInstallPrompt;
