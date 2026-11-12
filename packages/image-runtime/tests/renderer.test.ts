import { afterEach, describe, expect, test } from "bun:test";
import type { Step } from "@pixel/effects";
import { createRenderer, type RenderRequest } from "@pixel/image-runtime";
import { stageKeys } from "@pixel/image-runtime";

const pixels = new Uint8ClampedArray([
  200, 100, 50, 255, 100, 150, 200, 255,
  20, 40, 60, 255, 80, 100, 120, 255,
]);
const revoked: string[] = [];
let worker: FakeWorker;
let originalBitmap: typeof globalThis.createImageBitmap;
let originalDocument: Document | undefined;
let browserMocked = false;

class FakeWorker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  postMessage(message: any) {
    if (message.remove) return;
    const keys = stageKeys(
      message.sourceHash,
      message.steps as Step[],
      message.width,
      message.height,
    );
    const delay = message.revision === 1 ? 35 : 4;
    setTimeout(() => {
      if (this.terminated) return;
      this.onmessage?.({
        data: {
          id: message.id,
          targetId: message.targetId,
          requestId: message.requestId,
          revision: message.revision,
          stages: keys.map((key: string, index: number) => ({
            key,
            hash: `${message.steps[index].type}-${message.steps[index].value}`,
            blob: new Blob([`preview-${key}`], { type: "image/png" }),
          })),
          histogram: [],
        },
      } as MessageEvent);
    }, delay);
  }
  terminate() {
    this.terminated = true;
  }
}

function mockBrowser() {
  if (!browserMocked) {
    originalBitmap = globalThis.createImageBitmap;
    originalDocument = globalThis.document;
    browserMocked = true;
  }
  Object.defineProperty(globalThis, "createImageBitmap", {
    configurable: true,
    value: async () => ({ width: 2, height: 2, close() {} }),
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          drawImage() {},
          getImageData: () => ({
            data: new Uint8ClampedArray(pixels),
            width: 2,
            height: 2,
          }),
        }),
      }),
    },
  });
}

afterEach(() => {
  if (originalBitmap)
    Object.defineProperty(globalThis, "createImageBitmap", {
      configurable: true,
      value: originalBitmap,
    });
  if (originalDocument)
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: originalDocument,
    });
  else delete (globalThis as { document?: Document }).document;
  browserMocked = false;
  revoked.length = 0;
});

const step = (type: Step["type"], value: number): Step => ({
  id: crypto.randomUUID(),
  type,
  name: type,
  enabled: true,
  value,
});

function makeRenderer() {
  worker = new FakeWorker();
  let urlCounter = 0;
  return createRenderer({
    workerFactory: () => worker as never,
    createObjectURL: () => `blob:test-${++urlCounter}`,
    revokeObjectURL: (url) => revoked.push(url),
  });
}

async function importAsset(renderer: ReturnType<typeof createRenderer>) {
  mockBrowser();
  return renderer.importFile(
    new File(["source"], "photo.jpg", { type: "image/jpeg" }),
  );
}

const wait = (duration = 60) => new Promise((resolve) => setTimeout(resolve, duration));

describe("renderer session", () => {
  test("renders independent target paths and shares identical stage URLs", async () => {
    const renderer = makeRenderer();
    const firstAsset = await importAsset(renderer);
    const secondAsset = await importAsset(renderer);
    const firstSteps = [step("exposure", 0.5), step("contrast", 20)];
    const secondSteps = [step("exposure", 0.5), step("temperature", -20)];
    renderer.submit({
      requestId: 1,
      revision: 2,
      targets: [
        { targetId: "contrast-node", assetId: firstAsset.id, steps: firstSteps },
        { targetId: "temperature-node", assetId: secondAsset.id, steps: secondSteps },
      ],
    });
    await wait();
    const contrast = renderer.getTarget("contrast-node")!;
    const temperature = renderer.getTarget("temperature-node")!;
    expect(contrast.status).toBe("success");
    expect(temperature.status).toBe("success");
    expect(contrast.stages[0].key).toBe(temperature.stages[0].key);
    expect(contrast.stages[0].url).toBe(temperature.stages[0].url);
    expect(contrast.stages.at(-1)?.key).not.toBe(temperature.stages.at(-1)?.key);
    renderer.dispose();
  });

  test("ignores older responses and releases results for removed targets", async () => {
    const renderer = makeRenderer();
    const asset = await importAsset(renderer);
    const first = step("exposure", 0.25);
    const latest = step("exposure", 1.25);
    renderer.submit({
      requestId: 1,
      revision: 1,
      targets: [{ targetId: "node", assetId: asset.id, steps: [first] }],
    });
    renderer.submit({
      requestId: 2,
      revision: 2,
      targets: [{ targetId: "node", assetId: asset.id, steps: [latest] }],
    });
    await wait();
    expect(renderer.getTarget("node")?.revision).toBe(2);
    expect(renderer.getTarget("node")?.stages[0].hash).toBe("exposure-1.25");

    renderer.submit({
      requestId: 3,
      revision: 1,
      targets: [{ targetId: "removed", assetId: asset.id, steps: [first] }],
    });
    renderer.releaseTarget("removed");
    await wait();
    expect(renderer.getTarget("removed")).toBeUndefined();
    renderer.dispose();
  });

  test("retains a shared URL until the final target releases it", async () => {
    const renderer = makeRenderer();
    const asset = await importAsset(renderer);
    const steps = [step("exposure", 0.5)];
    const request: RenderRequest = {
      requestId: 1,
      revision: 1,
      targets: [
        { targetId: "first", assetId: asset.id, steps },
        { targetId: "second", assetId: asset.id, steps },
      ],
    };
    renderer.submit(request);
    await wait();
    const sharedUrl = renderer.getTarget("first")!.stages[0].url;
    expect(renderer.getTarget("second")!.stages[0].url).toBe(sharedUrl);
    renderer.releaseTarget("first");
    expect(revoked).not.toContain(sharedUrl);
    renderer.releaseTarget("second");
    expect(revoked).toContain(sharedUrl);
    renderer.dispose();
    expect(worker.terminated).toBe(true);
  });
});
