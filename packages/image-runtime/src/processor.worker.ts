import { processPixels, histogramBins } from "@pixel/effects";
import { StageCache } from "./stage-cache";
import { imageHash } from "./hash";
import type { WorkerRequest } from "./worker-protocol";
const cache = new StageCache();
// Serialize async encoding so worker requests cannot interleave cache mutations.
let queue = Promise.resolve();
self.onmessage = (
  event: MessageEvent<WorkerRequest>,
) => {
  const data = event.data;
  queue = queue.then(async () => {
    if ("remove" in data) {
      cache.remove(data.remove);
      return;
    }
    const { id, imageId, sourceHash, pixels, width, height, steps, known } =
      data;
    try {
      // Full-resolution exports use a short-lived worker and need only the final pixels.
      if (!imageId) {
        const result = processPixels(pixels, width, height, [...steps]);
        self.postMessage(
          { id, pixels: result, width, height },
          { transfer: [result.buffer] },
        );
        return;
      }
      const stages = [];
      const rendered = cache.render(sourceHash ?? "", pixels, width, height, [...steps]);
      for (const stage of rendered) {
        let blob: Blob | undefined;
        if (!known?.includes(stage.key)) {
          const canvas = new OffscreenCanvas(width, height);
          canvas
            .getContext("2d")!
            .putImageData(
              new ImageData(new Uint8ClampedArray(stage.pixels), width, height),
              0,
              0,
            );
          blob = await canvas.convertToBlob({ type: "image/png" });
        }
        stages.push({
          key: stage.key,
          hash: await imageHash(stage.pixels, width, height),
          blob,
        });
      }
      self.postMessage({
        id,
        imageId,
        targetId: data.targetId,
        requestId: data.requestId,
        revision: data.revision,
        stages,
        histogram: histogramBins(rendered.at(-1)?.pixels || pixels),
      });
    } catch {
      self.postMessage({
        id,
        imageId,
        targetId: data.targetId,
        requestId: data.requestId,
        revision: data.revision,
        error: true,
      });
    }
  });
};
