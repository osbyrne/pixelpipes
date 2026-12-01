import { describe, expect, test } from "bun:test";
import { PROCESSING_VERSION, StageCache, stageKeys } from "../../src/runtime";
import { processPixels, type Step } from "../../src/effects";
const source = new Uint8ClampedArray([100, 120, 140, 128]);
const steps: Step[] = [
  {
    id: "a",
    type: "temperature",
    name: "Temperature",
    value: 20,
    enabled: true,
  },
  { id: "b", type: "contrast", name: "Contrast", value: 12, enabled: true },
];
describe("cumulative stage cache", () => {
  test("cache keys include version, dimensions, source fingerprint, and ordered settings", () => {
    const keys = stageKeys("pixel-fingerprint", steps, 800, 500);
    expect(
      keys[0].startsWith(
        `${PROCESSING_VERSION}:800x500:pixel-fingerprint:`,
      ),
    ).toBe(true);
    expect(stageKeys("pixel-fingerprint", steps, 400, 250)[0]).not.toBe(keys[0]);
    expect(stageKeys("different-fingerprint", steps, 800, 500)[0]).not.toBe(keys[0]);
    expect(stageKeys("pixel-fingerprint", [...steps].reverse(), 800, 500)[1]).not.toBe(keys[1]);
  });

  test("renders every prefix and reuses upstream pixels when a later effect changes", () => {
    const cache = new StageCache();
    const first = cache.render("one", source, 1, 1, steps);
    expect(first[0].pixels).toEqual(
      processPixels(source, 1, 1, steps.slice(0, 1)),
    );
    expect(first[1].pixels).toEqual(processPixels(source, 1, 1, steps));
    const changed = cache.render("one", source, 1, 1, [
      steps[0],
      { ...steps[1], value: 40 },
    ]);
    expect(changed[0].pixels).toBe(first[0].pixels);
    expect(changed[1].pixels).not.toEqual(first[1].pixels);
    expect(cache.render("one", source, 1, 1, steps)[1].pixels).toBe(
      first[1].pixels,
    );
  });
  test("isolates images and invalidates reordered and bypassed prefixes", () => {
    const cache = new StageCache();
    const first = cache.render("one", source, 1, 1, steps);
    const other = cache.render(
      "two",
      new Uint8ClampedArray([10, 20, 30, 0]),
      1,
      1,
      steps,
    );
    expect(other[1].pixels).not.toEqual(first[1].pixels);
    const reordered = cache.render("one", source, 1, 1, [...steps].reverse());
    expect(reordered[1].pixels).toEqual(
      processPixels(source, 1, 1, [...steps].reverse()),
    );
    const bypass = cache.render("one", source, 1, 1, [
      { ...steps[0], enabled: false },
      steps[1],
    ]);
    expect(bypass[0].pixels).toEqual(source);
    expect(bypass[1].pixels).toEqual(processPixels(source, 1, 1, [steps[1]]));
    cache.remove("one");
    expect(cache.render("one", source, 1, 1, steps)[0].pixels).not.toBe(
      first[0].pixels,
    );
  });
  test("evicts old entries when the memory budget is exceeded", () => {
    const cache = new StageCache(4);
    const first = cache.render("one", source, 1, 1, steps);
    expect(cache.render("one", source, 1, 1, steps)[0].pixels).not.toBe(
      first[0].pixels,
    );
  });
});
