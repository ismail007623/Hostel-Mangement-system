"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

// "Install app" prompt for the PWA. Shows only when the browser says
// the app is installable (beforeinstallprompt) and the user has not
// dismissed it before. Hidden when already running as installed app.

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "taqwa-install-dismissed";

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    if (localStorage.getItem(DISMISS_KEY) === "1") return;

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    const onInstalled = () => setVisible(false);

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!visible || !deferred) return null;

  const install = async () => {
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") setVisible(false);
    setDeferred(null);
  };

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setVisible(false);
  };

  return (
    <div className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-card border border-line bg-white p-4 shadow-lg sm:inset-x-auto sm:right-6 sm:mx-0">
      <img src="/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-btn" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">Install Taqwa Hostel app</p>
        <p className="text-xs text-muted">Add to home screen — opens like a real app.</p>
      </div>
      <button
        onClick={install}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-btn bg-[#103D30] px-3.5 text-sm font-semibold text-white"
      >
        <Download size={16} />
        Install
      </button>
      <button
        onClick={dismiss}
        aria-label="Dismiss"
        className="shrink-0 rounded-btn p-1.5 text-muted hover:text-ink"
      >
        <X size={18} />
      </button>
    </div>
  );
}
