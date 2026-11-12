import { expect, test } from "bun:test";
import { describeBackend } from "@pixel/linear-editor/backend";
import { imageHash, stageKeys } from "@pixel/image-runtime";
import type { PipelineImage } from "@pixel/linear-editor/image";
import type { Step } from "@pixel/effects";
const steps: Step[] = [
  { id: "a", name: "Exposure", type: "exposure", enabled: true, value: 1 },
  { id: "b", name: "Contrast", type: "contrast", enabled: false, value: 20 },
];
const keys = stageKeys("source-hash", steps, 160, 80);
const image: PipelineImage = {
  id: "one",
  sourceHash: "source-hash",
  filename: "one.png",
  url: "blob:source",
  width: 200,
  height: 100,
  previewWidth: 160,
  previewHeight: 80,
  busy: false,
  stages: [
    { key: keys[0], hash: "first-hash", url: "blob:first" },
    { key: keys[1], hash: "final-hash", url: "blob:final" },
  ],
};

test("backend lists source and cached renders with applied settings and remaining steps", () => {
  const state = describeBackend([image], steps);
  const renders = state.images[0].renderings;
  expect(renders[0].hash).toBe("source-hash");
  expect(renders[0].nextSteps).toHaveLength(2);
  expect(renders[1].hash).toBe("first-hash");
  expect(renders[1].appliedEffects[0].settings.value).toBe(1);
  expect(renders[1].nextSteps[0].enabled).toBe(false);
  expect(renders[2].nextSteps).toHaveLength(0);
  expect(JSON.parse(JSON.stringify(state))).toEqual(state);
});
test("backend rejects stale cached stages and describes the pending work", () => {
  const state = describeBackend(
    [image],
    [steps[0], { ...steps[1], enabled: true }],
  );
  const renders = state.images[0].renderings;
  expect(renders[1].status).toBe("cached");
  expect(renders[2].status).toBe("pending");
  expect(renders[2].hash).toBeNull();
  expect(renders[2].appliedEffects).toHaveLength(1);
  expect(renders[2].nextSteps[0].enabled).toBe(true);
});
test("content hashes identify identical pixels and include dimensions and alpha", async () => {
  const pixels = new Uint8ClampedArray([100, 120, 140, 128, 20, 30, 40, 255]);
  const hash = await imageHash(pixels, 2, 1);
  expect(hash).toMatch(/^[a-f0-9]{64}$/);
  expect(await imageHash(new Uint8ClampedArray(pixels), 2, 1)).toBe(hash);
  expect(await imageHash(pixels, 1, 2)).not.toBe(hash);
  pixels[3] = 0;
  expect(await imageHash(pixels, 2, 1)).not.toBe(hash);
});
