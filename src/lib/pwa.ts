import { createSignal } from "solid-js";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type InstallOutcome = "accepted" | "dismissed" | "unavailable";
export type InstallGuidePlatform = "ios-safari" | "macos-safari" | "browser";

type MatchMediaLike = (query: string) => {
  matches: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
};

type PwaWindowLike = {
  matchMedia?: MatchMediaLike;
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
  ) => void;
  removeEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
  ) => void;
};

type PwaNavigatorLike = {
  userAgent?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  serviceWorker?: Pick<ServiceWorkerContainer, "register">;
};

export function detectStandalone(
  win: Pick<PwaWindowLike, "matchMedia"> | undefined = typeof window !==
  "undefined"
    ? window
    : undefined,
  nav: Pick<PwaNavigatorLike, "standalone"> | undefined = typeof navigator !==
  "undefined"
    ? (navigator as PwaNavigatorLike)
    : undefined,
): boolean {
  if (nav?.standalone === true) return true;
  if (!win?.matchMedia) return false;
  return (
    win.matchMedia("(display-mode: standalone)").matches ||
    win.matchMedia("(display-mode: window-controls-overlay)").matches ||
    win.matchMedia("(display-mode: minimal-ui)").matches
  );
}

export function detectInstallGuidePlatform(
  userAgent = typeof navigator !== "undefined" ? navigator.userAgent : "",
  maxTouchPoints = typeof navigator !== "undefined"
    ? navigator.maxTouchPoints
    : 0,
): InstallGuidePlatform {
  const isIosDevice =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  const isSafariEngine =
    /Safari/i.test(userAgent) &&
    !/Chrome|Chromium|CriOS|FxiOS|Edg|EdgiOS|OPR|OPiOS|Firefox/i.test(
      userAgent,
    );

  if (isIosDevice && isSafariEngine) return "ios-safari";
  if (/Macintosh/i.test(userAgent) && isSafariEngine) return "macos-safari";
  return "browser";
}

export function createPwaController(options?: {
  window?: PwaWindowLike;
  navigator?: PwaNavigatorLike;
}) {
  const win =
    options?.window ??
    (typeof window !== "undefined" ? (window as unknown as PwaWindowLike) : undefined);
  const nav =
    options?.navigator ??
    (typeof navigator !== "undefined"
      ? (navigator as PwaNavigatorLike)
      : undefined);

  const [deferredPrompt, setDeferredPrompt] =
    createSignal<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = createSignal<boolean>(
    detectStandalone(win, nav),
  );
  const [installing, setInstalling] = createSignal(false);

  let latestPrompt: BeforeInstallPromptEvent | null = null;
  let latestInstalled = detectStandalone(win, nav);

  const updatePrompt = (next: BeforeInstallPromptEvent | null) => {
    latestPrompt = next;
    setDeferredPrompt(next);
  };

  const updateInstalled = (next: boolean) => {
    latestInstalled = next;
    setInstalled(next);
  };

  const platform: InstallGuidePlatform = detectInstallGuidePlatform(
    nav?.userAgent ?? "",
    nav?.maxTouchPoints ?? 0,
  );

  const canPromptInstall = () => !installed() && deferredPrompt() !== null;
  const showHeaderInstall = () =>
    !installed() && (deferredPrompt() !== null || platform === "ios-safari");

  const installedListeners = new Set<() => void>();
  let attached = false;

  const onAppInstalled = (callback: () => void) => {
    installedListeners.add(callback);
    return () => {
      installedListeners.delete(callback);
    };
  };

  const attachListeners = () => {
    if (attached || !win) return () => {};
    attached = true;

    const handleBeforeInstallPrompt = (event: Event) => {
      const promptEvent = event as BeforeInstallPromptEvent;
      if (typeof promptEvent.prompt !== "function") return;
      promptEvent.preventDefault();
      if (!latestInstalled) {
        updatePrompt(promptEvent);
      }
    };

    const handleAppInstalled = () => {
      updatePrompt(null);
      updateInstalled(true);
      setInstalling(false);
      for (const callback of installedListeners) callback();
    };

    win.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    win.addEventListener("appinstalled", handleAppInstalled);

    const standaloneMedia = win.matchMedia?.("(display-mode: standalone)");
    const handleDisplayModeChange = () => {
      if (detectStandalone(win, nav)) {
        updateInstalled(true);
        updatePrompt(null);
      }
    };
    standaloneMedia?.addEventListener?.("change", handleDisplayModeChange);

    return () => {
      attached = false;
      win.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      win.removeEventListener("appinstalled", handleAppInstalled);
      standaloneMedia?.removeEventListener?.("change", handleDisplayModeChange);
    };
  };

  const promptInstall = async (): Promise<InstallOutcome> => {
    const promptEvent = latestPrompt;
    if (!promptEvent || latestInstalled) return "unavailable";
    setInstalling(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      updatePrompt(null);
      if (choice.outcome === "accepted") {
        updateInstalled(true);
      }
      return choice.outcome;
    } catch {
      updatePrompt(null);
      return "unavailable";
    } finally {
      setInstalling(false);
    }
  };

  const registerServiceWorker = async (swUrl = "/sw.js") => {
    if (!nav?.serviceWorker) return null;
    try {
      return await nav.serviceWorker.register(swUrl, { scope: "/" });
    } catch {
      return null;
    }
  };

  return {
    platform,
    isInstalled: installed,
    isInstalling: installing,
    canPromptInstall,
    showHeaderInstall,
    attachListeners,
    onAppInstalled,
    promptInstall,
    registerServiceWorker,
  };
}

export const pwa = createPwaController();
