import { createMemo } from "solid-js";
import type { Step } from "@pixel/effects";
import { createProject, type ProjectStorage } from "./project";
import { createImageProcessor, type PipelineImage } from "./image";
import { stageKeys } from "@pixel/image-runtime";

export type EffectSettings = {
  id: string;
  type: Step["type"];
  name: string;
  enabled: boolean;
  settings: { value: number };
};
export type Rendering = {
  key: string;
  hash: string | null;
  url: string | null;
  status: "cached" | "pending" | "error";
  plannedEffects: EffectSettings[];
  appliedEffects: EffectSettings[];
  nextSteps: EffectSettings[];
};
export type BackendState = {
  effects: EffectSettings[];
  images: {
    id: string;
    filename: string;
    sourceHash: string;
    width: number;
    height: number;
    renderings: Rendering[];
  }[];
};
const effectSettings = (step: Step): EffectSettings => ({
  id: step.id,
  type: step.type,
  name: step.name,
  enabled: step.enabled,
  settings: { value: step.value },
});

/** Serializable description of the current render plan and its locally cached results. */
export function describeBackend(
  images: PipelineImage[],
  steps: Step[],
): BackendState {
  const effects = steps.map(effectSettings);
  return {
    effects,
    images: images.map((image) => {
      const keys = stageKeys(
        image.sourceHash,
        steps,
        image.previewWidth,
        image.previewHeight,
      );
      return {
        id: image.id,
        filename: image.filename,
        sourceHash: image.sourceHash,
        width: image.width,
        height: image.height,
        renderings: [
          {
            key: image.sourceHash,
            hash: image.sourceHash,
            url: image.url,
            status: "cached",
            plannedEffects: [],
            appliedEffects: [],
            nextSteps: effects,
          },
          ...keys.map((key, index): Rendering => {
            const cached = image.stages.find((stage) => stage.key === key);
            let completed = cached ? index + 1 : 0;
            if (!cached)
              while (
                completed < index &&
                image.stages.some((stage) => stage.key === keys[completed])
              )
                completed++;
            return {
              key,
              hash: cached?.hash ?? null,
              url: cached?.url ?? null,
              status: cached ? "cached" : image.error ? "error" : "pending",
              plannedEffects: effects.slice(0, index + 1),
              appliedEffects: effects.slice(0, completed),
              nextSteps: effects.slice(completed),
            };
          }),
        ],
      };
    }),
  };
}

/** One lifetime, one project, one renderer. Views own presentation state only. */
export function createBackend(
  notify: (message: string) => void,
  onLoad: () => void,
  options: {
    storageKey: string;
    storage?: ProjectStorage;
    legacyStorageKey?: string;
    demoImage?: { url: string; filename: string };
  },
) {
  const project = createProject({ ...options, notify });
  const processor = createImageProcessor(project.steps, notify, onLoad, {
    demoImage: options.demoImage,
  });
  const state = createMemo(() =>
    describeBackend(processor.images(), project.steps()),
  );
  return { ...project, ...processor, state };
}
