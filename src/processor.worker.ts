import { processPixels, type Step } from "./pipeline";
self.onmessage = (
  event: MessageEvent<{
    id: number;
    pixels: Uint8ClampedArray;
    width: number;
    height: number;
    steps: Step[];
  }>,
) => {
  const { id, pixels, width, height, steps } = event.data;
  const result = processPixels(pixels, width, height, steps);
  self.postMessage(
    { id, pixels: result, width, height },
    { transfer: [result.buffer] },
  );
};
