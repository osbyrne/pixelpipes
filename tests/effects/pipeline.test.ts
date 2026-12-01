import { describe, expect, test } from "bun:test";
import {
  processPixels,
  histogramBins,
  previewSize,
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
});
