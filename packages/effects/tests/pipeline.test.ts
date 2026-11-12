import { describe, expect, test } from "bun:test";
import { processPixels, histogramBins, type Step } from "@pixel/effects";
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
});
