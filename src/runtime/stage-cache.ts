import { processPixels, type Step } from "../effects";

export const PROCESSING_VERSION = "pixel-v1";

export function stageKeys(
  sourceFingerprint: string,
  steps: readonly Step[],
  width: number,
  height: number,
) {
  let key = `${PROCESSING_VERSION}:${width}x${height}:${sourceFingerprint}:`;
  return steps.map((step) => {
    const extra =
      step.type === "color_to_alpha"
        ? [step.color ?? "#ffffff", step.alphaThreshold ?? 100]
        : [];
    key += JSON.stringify([
      step.type,
      step.enabled,
      step.enabled ? step.value : 0,
      ...(step.enabled ? extra : []),
    ]);
    return key;
  });
}

/** Bounded in-memory LRU cache. Each key includes the complete effect prefix. */
export class StageCache {
  private entries = new Map<string, Uint8ClampedArray>();
  private bytes = 0;
  constructor(private limit = 64 * 1024 * 1024) {}
  render(
    imageId: string,
    source: Uint8ClampedArray,
    width: number,
    height: number,
    steps: Step[],
  ) {
    let pixels = source;
    return stageKeys(imageId, steps, width, height).map((key, i) => {
      let cached = this.entries.get(key);
      if (cached) {
        this.entries.delete(key);
        this.entries.set(key, cached);
      } else {
        cached = processPixels(pixels, width, height, [steps[i]]);
        this.entries.set(key, cached);
        this.bytes += cached.byteLength;
        while (this.bytes > this.limit && this.entries.size) {
          const oldest = this.entries.keys().next().value!;
          this.bytes -= this.entries.get(oldest)!.byteLength;
          this.entries.delete(oldest);
        }
      }
      pixels = cached;
      return { key, pixels };
    });
  }
  remove(imageId: string) {
    for (const [key, pixels] of this.entries)
      if (key.includes(`:${imageId}:`)) {
        this.bytes -= pixels.byteLength;
        this.entries.delete(key);
      }
  }
}
