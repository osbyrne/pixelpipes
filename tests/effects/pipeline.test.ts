import { describe, expect, test } from "bun:test";
import {
  DEFAULT_EXPORT_CONFIG,
  definitions,
  effectGroups,
  processImage,
  processPixels,
  histogramBins,
  previewSize,
  type Operation,
  type Step,
} from "../../src/effects";
const pixel = new Uint8ClampedArray([100, 120, 140, 255]);
const step = (type: Step["type"], value: number, enabled = true): Step => ({
  id: type,
  name: type,
  type,
  value,
  enabled,
});
describe("non-destructive pipeline", () => {
  test("preserves the source and alpha", () => {
    const result = processPixels(pixel, 1, 1, [step("exposure", 1)]);
    expect([...pixel]).toEqual([100, 120, 140, 255]);
    expect([...result]).toEqual([200, 240, 255, 255]);
    expect(result).not.toBe(pixel);
  });
  test("bypasses disabled edits", () => {
    expect(processPixels(pixel, 1, 1, [step("contrast", 50, false)])).toEqual(
      pixel,
    );
  });
  test("applies operations in pipeline order", () => {
    const a = processPixels(pixel, 1, 1, [
      step("temperature", 50),
      step("exposure", 1),
    ]);
    const b = processPixels(pixel, 1, 1, [
      step("exposure", 1),
      step("temperature", 50),
    ]);
    expect(a).not.toEqual(b);
  });
  test("desaturates to neutral gray", () => {
    const result = processPixels(pixel, 1, 1, [step("saturation", -100)]);
    expect(result[0]).toBe(result[1]);
    expect(result[1]).toBe(result[2]);
  });
  test("grain is reproducible", () => {
    expect(processPixels(pixel, 1, 1, [step("grain", 50)])).toEqual(
      processPixels(pixel, 1, 1, [step("grain", 50)]),
    );
  });
  test("zero adjustments are neutral", () => {
    expect(
      processPixels(pixel, 1, 1, [
        step("exposure", 0),
        step("contrast", 0),
        step("vignette", 0),
      ]),
    ).toEqual(pixel);
  });
  test("histograms include three channels of 64 bins", () => {
    const bins = histogramBins(pixel);
    expect(bins).toHaveLength(3);
    expect(bins.every((channel) => channel.length === 64)).toBe(true);
  });
  test("grain at export size matches the preview's grain, scaled up", () => {
    const gray = (width: number, height: number) =>
      new Uint8ClampedArray(width * height * 4).fill(128);
    const grain = [step("grain", 80)];
    // A 1600×1200 export previews at 800×600: each preview pixel covers 2×2.
    const preview = previewSize(1600, 1200);
    expect(preview).toEqual({ width: 800, height: 600 });
    const small = processPixels(gray(800, 600), 800, 600, grain);
    const large = processPixels(gray(1600, 1200), 1600, 1200, grain);
    for (const [x, y] of [[0, 0], [17, 3], [399, 299], [799, 599]]) {
      const expected = small[(y * 800 + x) * 4];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]])
        expect(large[((y * 2 + dy) * 1600 + x * 2 + dx) * 4]).toBe(expected);
    }
  });
  test("grain at preview size is unchanged", () => {
    const width = 5;
    const source = new Uint8ClampedArray(width * 3 * 4).fill(128);
    const result = processPixels(source, width, 3, [step("grain", 80)]);
    for (let i = 0; i < source.length; i += 4) {
      const seed = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
      const noise = (seed - Math.floor(seed) - 0.5) * 80 * 0.65;
      expect(result[i]).toBe(Math.min(255, Math.max(0, Math.round(128 + noise))));
    }
  });

  test("effectGroups are sorted alphabetically and cover every operation once", () => {
    const categories = effectGroups.map((g) => g.category);
    expect(categories).toEqual([...categories].sort((a, b) => a.localeCompare(b)));
    const allOps = effectGroups.flatMap((g) => g.operations);
    expect(new Set(allOps).size).toBe(allOps.length);
    expect(allOps.length).toBe(Object.keys(definitions).length);
    expect(allOps.length).toBeGreaterThanOrEqual(35);
    for (const group of effectGroups) {
      const names = group.operations.map((op) => definitions[op].name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
  });

  test("all GIMP effects are deterministic, preserve alpha (unless alpha-modifying), modify pixels at initial value, and respect neutral", () => {
    const width = 16;
    const height = 16;
    const image = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        // High-contrast color & luminance pattern so every filter has clear signal
        const block = (x < 8) !== (y < 8);
        image[i] = block ? 230 : 40 + x * 8;
        image[i + 1] = block ? 90 + y * 6 : 190;
        image[i + 2] = block ? 50 : 220 - y * 6;
        image[i + 3] = (x + y) % 3 === 0 ? 0 : (x + y) % 3 === 1 ? 127 : 255;
      }
    }

    for (const op of Object.keys(definitions) as Operation[]) {
      const def = definitions[op];
      if (op === "scale_image") {
        const s: Step = { ...step(op, 32), lockAspect: true, interpolation: "cubic" };
        const run1 = processImage(image, width, height, [s]);
        const run2 = processImage(image, width, height, [s]);
        expect(run1).toEqual(run2);
        expect([run1.width, run1.height]).toEqual([32, 32]);
        continue;
      }
      if (op === "crop_to_content") {
        const run1 = processImage(image, width, height, [step(op, 0)]);
        const run2 = processImage(image, width, height, [step(op, 0)]);
        expect(run1).toEqual(run2);
        continue;
      }
      if (op === "export") {
        const run1 = processImage(image, width, height, [
          { ...step(op, 0), exportConfig: { ...DEFAULT_EXPORT_CONFIG, metadata: { ...DEFAULT_EXPORT_CONFIG.metadata } } },
        ]);
        expect(run1.data).toEqual(image);
        continue;
      }
      const run1 = processPixels(image, width, height, [step(op, def.initial)]);
      const run2 = processPixels(image, width, height, [step(op, def.initial)]);
      expect(run1).toEqual(run2);
      expect(run1).not.toEqual(image);
      for (let i = 3; i < image.length; i += 4) {
        if (op === "color_to_alpha") {
          expect(run1[i]).toBeLessThanOrEqual(image[i]);
          if (image[i] === 0) expect(run1[i]).toBe(0);
        } else if (op === "threshold_alpha") {
          expect(run1[i] === 0 || run1[i] === 255).toBe(true);
        } else {
          expect(run1[i]).toBe(image[i]);
        }
      }
      if (def.neutral !== null) {
        const neutral = processPixels(image, width, height, [
          step(op, def.neutral),
        ]);
        expect(neutral).toEqual(image);
      }
    }
  });

  test("color_to_alpha keys target color with color and alpha thresholds and unmixes semi-transparent edges", () => {
    const src = new Uint8ClampedArray([
      255, 255, 255, 255, // pure white
      220, 220, 220, 255, // near white (distance ~0.137)
      128, 128, 128, 255, // mid gray (distance ~0.498)
      80, 80, 80, 255,    // dark gray (distance ~0.686)
      0, 0, 0, 255,       // pure black
    ]);

    // Default GIMP thresholds: color=0%, alpha=100%, target=#ffffff
    const base = processPixels(src, 5, 1, [
      { ...step("color_to_alpha", 0), color: "#ffffff", alphaThreshold: 100 },
    ]);
    expect(base[3]).toBe(0); // pure white -> transparent
    expect(base[19]).toBe(255); // pure black -> opaque
    // Mid gray unmixes to black (~0,0,0) at ~50% alpha
    expect(base[8]).toBe(0);
    expect(base[9]).toBe(0);
    expect(base[10]).toBe(0);
    expect(base[11]).toBeGreaterThanOrEqual(126);
    expect(base[11]).toBeLessThanOrEqual(128);

    // Color threshold 20% turns near-white fully transparent; alpha threshold 60% keeps dark gray opaque
    const tuned = processPixels(src, 5, 1, [
      { ...step("color_to_alpha", 20), color: "#ffffff", alphaThreshold: 60 },
    ]);
    expect(tuned[7]).toBe(0); // near-white <= 20% -> fully transparent
    expect(tuned[15]).toBe(255); // dark gray >= 60% -> fully opaque

    // Custom key color (#00ff00) removes green while leaving red opaque
    const chroma = new Uint8ClampedArray([0, 255, 0, 255, 255, 0, 0, 255]);
    const keyed = processPixels(chroma, 2, 1, [
      { ...step("color_to_alpha", 5), color: "#00ff00", alphaThreshold: 80 },
    ]);
    expect(keyed[3]).toBe(0);
    expect([...keyed.slice(4, 8)]).toEqual([255, 0, 0, 255]);
  });

  test("invert, threshold, and pixelize produce exact expected outputs", () => {
    const inverted = processPixels(pixel, 1, 1, [step("invert", 100)]);
    expect([...inverted]).toEqual([155, 135, 115, 255]);

    const thresh = processPixels(
      new Uint8ClampedArray([20, 20, 20, 255, 220, 220, 220, 255]),
      2,
      1,
      [step("threshold", 128)],
    );
    expect([...thresh]).toEqual([0, 0, 0, 255, 255, 255, 255, 255]);

    const pix = processPixels(
      new Uint8ClampedArray([
        0, 0, 0, 255, 100, 100, 100, 255,
        0, 0, 0, 255, 100, 100, 100, 255,
      ]),
      2,
      2,
      [step("pixelize", 2)],
    );
    expect([...pix.slice(0, 4)]).toEqual([50, 50, 50, 255]);
    expect([...pix.slice(12, 16)]).toEqual([50, 50, 50, 255]);
  });

  test("GIMP pipeline: color_to_alpha, scale_image, threshold_alpha, brightness_contrast, threshold, crop_to_content", () => {
    // 8x8 image: white background with a 4x4 colored logo centered at (2..5, 2..5)
    const w = 8, h = 8;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const inLogo = x >= 2 && x <= 5 && y >= 2 && y <= 5;
        src[i] = inLogo ? 40 : 255;
        src[i + 1] = inLogo ? 90 : 255;
        src[i + 2] = inLogo ? 180 : 255;
        src[i + 3] = 255;
      }
    }

    const commonSteps: Step[] = [
      {
        ...step("color_to_alpha", 0),
        color: "#ffffff",
        alphaThreshold: 100,
        blendMode: "replace",
        opacity: 100,
      },
      {
        ...step("scale_image", 16),
        lockAspect: true,
        interpolation: "cubic",
        resolution: 250,
        resolutionUnit: "ppi",
      },
      step("threshold_alpha", 0.3),
      { ...step("brightness_contrast", -127), brightness: 0 },
    ];

    // Black artwork branch: threshold [255, 255] + crop to content
    const black = processImage(src, w, h, [
      ...commonSteps,
      { ...step("threshold", 255), thresholdHigh: 255, channel: "luma" },
      { ...step("crop_to_content", 0), cropMode: "auto" },
    ]);
    expect(black.resolutionDpi).toBe(250);
    // Cropped tighter than 16x16 (original 4x4 scaled 2x -> ~8x8)
    expect(black.width).toBeLessThan(16);
    expect(black.height).toBeLessThan(16);
    expect(black.width).toBeGreaterThanOrEqual(6);
    // Every opaque pixel is pure black (0,0,0,255) and every non-opaque pixel has alpha 0
    let opaqueCount = 0;
    for (let i = 0; i < black.data.length; i += 4) {
      if (black.data[i + 3] > 0) {
        opaqueCount++;
        expect([black.data[i], black.data[i + 1], black.data[i + 2], black.data[i + 3]]).toEqual([0, 0, 0, 255]);
      }
    }
    expect(opaqueCount).toBeGreaterThan(0);

    // White artwork branch: threshold [0, 255] + crop to content
    const white = processImage(src, w, h, [
      ...commonSteps,
      { ...step("threshold", 0), thresholdHigh: 255, channel: "luma" },
      { ...step("crop_to_content", 0), cropMode: "auto" },
    ]);
    let whiteOpaque = 0;
    for (let i = 0; i < white.data.length; i += 4) {
      if (white.data[i + 3] > 0) {
        whiteOpaque++;
        expect([white.data[i], white.data[i + 1], white.data[i + 2], white.data[i + 3]]).toEqual([255, 255, 255, 255]);
      }
    }
    expect(whiteOpaque).toBe(opaqueCount);
  });

  test("scale_image supports ppmm resolution, preview capping, and all interpolation modes", () => {
    const src = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255,
      0, 0, 255, 255, 255, 255, 0, 128,
    ]);
    for (const interp of ["none", "linear", "cubic", "lanczos"] as const) {
      const scaled = processImage(src, 2, 2, [
        { ...step("scale_image", 8), lockAspect: true, interpolation: interp, resolution: 10, resolutionUnit: "ppmm" },
      ]);
      expect([scaled.width, scaled.height]).toEqual([8, 8]);
      expect(scaled.resolutionDpi).toBeCloseTo(254, 1);
    }
    // Preview mode caps bitmap to 800px while preserving logical 4000x2000 dimensions
    const previewScaled = processImage(
      src,
      2,
      2,
      [{ ...step("scale_image", 4000), lockAspect: false, targetHeight: 2000, interpolation: "cubic" }],
      { preview: true, sourceWidth: 200, sourceHeight: 200 },
    );
    expect([previewScaled.logicalWidth, previewScaled.logicalHeight]).toEqual([4000, 2000]);
    expect([previewScaled.width, previewScaled.height]).toEqual([800, 400]);
  });

  test("color_to_alpha blendMode and opacity modulate effect strength", () => {
    const white = new Uint8ClampedArray([255, 255, 255, 255]);
    const halfReplace = processPixels(white, 1, 1, [
      { ...step("color_to_alpha", 0), color: "#ffffff", alphaThreshold: 100, blendMode: "replace", opacity: 50 },
    ]);
    expect(halfReplace[3]).toBeGreaterThanOrEqual(127);
    expect(halfReplace[3]).toBeLessThanOrEqual(128);

    const normalOver = processPixels(white, 1, 1, [
      { ...step("color_to_alpha", 0), color: "#ffffff", alphaThreshold: 100, blendMode: "normal", opacity: 100 },
    ]);
    // Compositing transparent result over opaque white leaves alpha 255
    expect(normalOver[3]).toBe(255);
  });

  test("threshold supports alpha and individual RGB channels with low/high range", () => {
    const src = new Uint8ClampedArray([
      200, 10, 10, 50,
      10, 200, 10, 255,
    ]);
    const red = processPixels(src, 2, 1, [
      { ...step("threshold", 100), thresholdHigh: 255, channel: "red" },
    ]);
    expect([...red.slice(0, 4)]).toEqual([255, 255, 255, 50]);
    expect([...red.slice(4, 8)]).toEqual([0, 0, 0, 255]);

    const alpha = processPixels(src, 2, 1, [
      { ...step("threshold", 200), thresholdHigh: 255, channel: "alpha" },
    ]);
    expect([...alpha.slice(0, 4)]).toEqual([0, 0, 0, 50]);
    expect([...alpha.slice(4, 8)]).toEqual([255, 255, 255, 255]);
  });
});
