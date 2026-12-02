import { describe, expect, test } from "bun:test";
import { createRoot, flush } from "solid-js";
import {
  createPwaController,
  detectInstallGuidePlatform,
  detectStandalone,
  type BeforeInstallPromptEvent,
} from "../../src/lib/pwa";

function createFakeWindow(standalone = false) {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  let standaloneMatches = standalone;
  const mediaListeners = new Set<() => void>();

  return {
    window: {
      matchMedia(query: string) {
        return {
          matches:
            query === "(display-mode: standalone)" ? standaloneMatches : false,
          addEventListener(_type: string, listener: () => void) {
            if (query === "(display-mode: standalone)") {
              mediaListeners.add(listener);
            }
          },
          removeEventListener(_type: string, listener: () => void) {
            mediaListeners.delete(listener);
          },
        };
      },
      addEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject,
      ) {
        let set = listeners.get(type);
        if (!set) {
          set = new Set();
          listeners.set(type, set);
        }
        set.add(listener);
      },
      removeEventListener(
        type: string,
        listener: EventListenerOrEventListenerObject,
      ) {
        listeners.get(type)?.delete(listener);
      },
    },
    dispatch(event: Event) {
      for (const listener of listeners.get(event.type) ?? []) {
        if (typeof listener === "function") listener(event);
        else listener.handleEvent(event);
      }
    },
    setStandalone(next: boolean) {
      standaloneMatches = next;
      for (const listener of mediaListeners) listener();
    },
  };
}

function createInstallEvent(outcome: "accepted" | "dismissed") {
  let prevented = false;
  let prompted = false;
  const event = Object.assign(new Event("beforeinstallprompt"), {
    platforms: ["web"],
    preventDefault() {
      prevented = true;
    },
    async prompt() {
      prompted = true;
    },
    userChoice: Promise.resolve({ outcome, platform: "web" }),
  }) as BeforeInstallPromptEvent;

  return {
    event,
    wasPrevented: () => prevented,
    wasPrompted: () => prompted,
  };
}

describe("PWA install platform detection", () => {
  test("classifies iOS Safari, iPadOS Safari, macOS Safari, and Chromium/other browsers", () => {
    expect(
      detectInstallGuidePlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
        5,
      ),
    ).toBe("ios-safari");

    expect(
      detectInstallGuidePlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
        5,
      ),
    ).toBe("ios-safari");

    expect(
      detectInstallGuidePlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
        0,
      ),
    ).toBe("macos-safari");

    expect(
      detectInstallGuidePlatform(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1",
        5,
      ),
    ).toBe("browser");

    expect(
      detectInstallGuidePlatform(
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        0,
      ),
    ).toBe("browser");
  });

  test("detects standalone mode from navigator.standalone or display-mode media queries", () => {
    expect(detectStandalone(undefined, { standalone: true })).toBe(true);
    expect(
      detectStandalone(createFakeWindow(true).window, { standalone: false }),
    ).toBe(true);
    expect(
      detectStandalone(createFakeWindow(false).window, { standalone: false }),
    ).toBe(false);
  });
});

describe("PWA install controller", () => {
  test("captures beforeinstallprompt, triggers install, and handles appinstalled", async () => {
    const fake = createFakeWindow(false);
    let registered: { url: string; scope?: string } | null = null;
    let installedCount = 0;

    await createRoot(async (dispose) => {
      try {
        const controller = createPwaController({
          window: fake.window,
          navigator: {
            userAgent:
              "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            maxTouchPoints: 0,
            serviceWorker: {
              register(url, options) {
                registered = { url: String(url), scope: options?.scope };
                return Promise.resolve({} as ServiceWorkerRegistration);
              },
            },
          },
        });

        const detach = controller.attachListeners();
        const unsubInstalled = controller.onAppInstalled(() => {
          installedCount++;
        });

        expect(controller.canPromptInstall()).toBe(false);
        expect(controller.showHeaderInstall()).toBe(false);

        const installEvent = createInstallEvent("accepted");
        fake.dispatch(installEvent.event);
        flush();
        expect(installEvent.wasPrevented()).toBe(true);
        expect(controller.canPromptInstall()).toBe(true);
        expect(controller.showHeaderInstall()).toBe(true);

        const outcome = await controller.promptInstall();
        flush();
        expect(installEvent.wasPrompted()).toBe(true);
        expect(outcome).toBe("accepted");
        expect(controller.isInstalled()).toBe(true);
        expect(controller.canPromptInstall()).toBe(false);
        expect(await controller.promptInstall()).toBe("unavailable");

        fake.dispatch(new Event("appinstalled"));
        flush();
        expect(installedCount).toBe(1);

        await controller.registerServiceWorker();
        expect(registered).toEqual({ url: "/sw.js", scope: "/" });

        unsubInstalled();
        detach();
      } finally {
        dispose();
      }
    });
  });

  test("handles dismissed install prompts without marking as installed", async () => {
    const fake = createFakeWindow(false);

    await createRoot(async (dispose) => {
      try {
        const controller = createPwaController({
          window: fake.window,
          navigator: { userAgent: "Chrome/131.0.0.0", maxTouchPoints: 0 },
        });
        const detach = controller.attachListeners();

        const installEvent = createInstallEvent("dismissed");
        fake.dispatch(installEvent.event);
        flush();
        expect(controller.canPromptInstall()).toBe(true);

        const outcome = await controller.promptInstall();
        flush();
        expect(outcome).toBe("dismissed");
        expect(controller.isInstalled()).toBe(false);
        expect(controller.canPromptInstall()).toBe(false);

        detach();
      } finally {
        dispose();
      }
    });
  });

  test("shows header install affordance on iOS Safari when not standalone", () => {
    const fake = createFakeWindow(false);
    createRoot((dispose) => {
      try {
        const controller = createPwaController({
          window: fake.window,
          navigator: {
            userAgent:
              "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
            maxTouchPoints: 5,
            standalone: false,
          },
        });
        expect(controller.platform).toBe("ios-safari");
        expect(controller.canPromptInstall()).toBe(false);
        expect(controller.showHeaderInstall()).toBe(true);
      } finally {
        dispose();
      }
    });
  });
});
