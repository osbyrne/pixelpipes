import { processImage, stepExtraKey, type Step } from "../effects";

export const PROCESSING_VERSION = "pixel-v2";

export type CachedStage = {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  logicalWidth: number;
  logicalHeight: number;
  resolutionDpi?: number;
};

export function stageKeys(
  sourceFingerprint: string,
  steps: readonly Step[],
  width: number,
  height: number,
  sourceWidth = width,
  sourceHeight = height,
) {
  const sourceSuffix =
    sourceWidth !== width || sourceHeight !== height
      ? `@${sourceWidth}x${sourceHeight}`
      : "";
  let key = `${PROCESSING_VERSION}:${width}x${height}${sourceSuffix}:${sourceFingerprint}:`;
  return steps.map((step) => {
    key += JSON.stringify([
      step.type,
      step.enabled,
      step.enabled ? step.value : 0,
      ...(step.enabled ? stepExtraKey(step) : []),
    ]);
    return key;
  });
}

/** Bounded in-memory LRU cache. Each key includes the complete effect prefix. */
export class StageCache {
  private entries = new Map<string, CachedStage>();
  private bytes = 0;
  constructor(private limit = 64 * 1024 * 1024) {}
  render(
    imageId: string,
    source: Uint8ClampedArray,
    width: number,
    height: number,
    steps: Step[],
    sourceWidth = width,
    sourceHeight = height,
  ) {
    let pixels = source;
    let curW = width;
    let curH = height;
    let curLogicalW = sourceWidth;
    let curLogicalH = sourceHeight;
    let curDpi: number | undefined;
    const isPreview = sourceWidth !== width || sourceHeight !== height || steps.some((s) => s.type === "scale_image");

    return stageKeys(
      imageId,
      steps,
      width,
      height,
      sourceWidth,
      sourceHeight,
    ).map((key, i) => {
      let cached = this.entries.get(key);
      if (cached) {
        this.entries.delete(key);
        this.entries.set(key, cached);
      } else {
        const processed = processImage(pixels, curW, curH, [steps[i]], {
          preview: isPreview,
          sourceWidth: curLogicalW,
          sourceHeight: curLogicalH,
        });
        cached = {
          pixels: processed.data,
          width: processed.width,
          height: processed.height,
          logicalWidth: processed.logicalWidth,
          logicalHeight: processed.logicalHeight,
          resolutionDpi: processed.resolutionDpi ?? curDpi,
        };
        this.entries.set(key, cached);
        this.bytes += cached.pixels.byteLength;
        while (this.bytes > this.limit && this.entries.size) {
          const oldest = this.entries.keys().next().value!;
          this.bytes -= this.entries.get(oldest)!.pixels.byteLength;
          this.entries.delete(oldest);
        }
      }
      pixels = cached.pixels;
      curW = cached.width;
      curH = cached.height;
      curLogicalW = cached.logicalWidth;
      curLogicalH = cached.logicalHeight;
      curDpi = cached.resolutionDpi;
      return {
        key,
        pixels: cached.pixels,
        width: cached.width,
        height: cached.height,
        logicalWidth: cached.logicalWidth,
        logicalHeight: cached.logicalHeight,
        resolutionDpi: cached.resolutionDpi,
      };
    });
  }
  remove(imageId: string) {
    for (const [key, entry] of this.entries)
      if (key.includes(`:${imageId}:`)) {
        this.bytes -= entry.pixels.byteLength;
        this.entries.delete(key);
      }
  }
}
