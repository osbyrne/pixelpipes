import { Effect } from "effect";
import { previewSize, type ExportStepConfig, type Step } from "../effects";
import {
  exportImageResult,
  type ExportImageResult,
} from "./export";
import { imageHash } from "./hash";
import { stageKeys } from "./stage-cache";
import { createProcessingWorker } from "./worker";
import type { WorkerResponse } from "./worker-protocol";

export type RenderTarget = {
  targetId: string;
  assetId: string;
  steps: readonly Step[];
};

export type RenderRequest = {
  requestId: number;
  revision: number;
  targets: readonly RenderTarget[];
};

export type RendererAsset = {
  id: string;
  filename: string;
  sourceHash: string;
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
  url: string;
  pixels: ImageData;
  blob: Blob;
};

export type RenderStage = {
  key: string;
  hash: string;
  url: string;
  width?: number;
  height?: number;
  logicalWidth?: number;
  logicalHeight?: number;
  resolutionDpi?: number;
};
export type TargetRenderResult = {
  targetId: string;
  assetId: string;
  requestId: number;
  revision: number;
  status: "pending" | "success" | "error";
  stages: RenderStage[];
  histogram: number[][];
  error?: RendererError;
};

export class RendererError extends Error {
  readonly _tag = "RendererError";
  constructor(
    message: string,
    readonly code: "ImportFailed" | "RenderFailed" | "AssetMissing" | "ExportFailed",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "RendererError";
  }
}

type WorkerLike = Pick<Worker, "postMessage" | "terminate"> & {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
};

export type RendererOptions = {
  workerFactory?: () => WorkerLike;
  createObjectURL?: (blob: Blob) => string;
  revokeObjectURL?: (url: string) => void;
};

export function createRenderer(options: RendererOptions = {}) {
  const assets = new Map<string, RendererAsset>();
  const targets = new Map<string, TargetRenderResult>();
  const refs = new Map<string, Set<string>>();
  const urls = new Map<
    string,
    {
      url: string;
      refs: number;
      width?: number;
      height?: number;
      logicalWidth?: number;
      logicalHeight?: number;
      resolutionDpi?: number;
    }
  >();
  const pending = new Map<
    number,
    {
      targetId: string;
      assetId: string;
      requestId: number;
      revision: number;
      /** Stage URLs the worker was told not to re-encode; held until the job settles. */
      pinned: string[];
    }
  >();
  const listeners = new Set<(result: TargetRenderResult) => void>();
  const makeUrl = options.createObjectURL ?? URL.createObjectURL.bind(URL);
  const revokeUrl = options.revokeObjectURL ?? URL.revokeObjectURL.bind(URL);
  let worker: WorkerLike | undefined;
  let nextJobId = 0;
  let disposed = false;

  const releaseKey = (key: string) => {
    const resource = urls.get(key);
    if (!resource) return;
    resource.refs -= 1;
    if (resource.refs <= 0) {
      revokeUrl(resource.url);
      urls.delete(key);
    }
  };

  const settleJob = (jobId: number) => {
    const info = pending.get(jobId);
    pending.delete(jobId);
    if (info) for (const key of info.pinned) releaseKey(key);
    return info;
  };

  const emit = (result: TargetRenderResult) => {
    targets.set(result.targetId, result);
    for (const listener of listeners) listener(result);
  };

  const workerInstance = () => {
    if (worker) return worker;
    worker = (options.workerFactory ?? createProcessingWorker)();
    worker.onmessage = ({ data }) => {
      const info = pending.get(data.id);
      if (!info) return;
      try {
        handleResponse(data, info);
      } finally {
        settleJob(data.id);
      }
    };
    const handleResponse = (
      data: WorkerResponse,
      info: NonNullable<ReturnType<typeof pending.get>>,
    ) => {
      const current = targets.get(info.targetId);
      if (
        !current ||
        current.status !== "pending" ||
        current.requestId !== info.requestId ||
        current.revision !== info.revision ||
        !assets.has(info.assetId)
      )
        return;
      if (data.error || !data.stages) {
        emit({
          ...current,
          status: "error",
          error: new RendererError(
            "Could not render this image.",
            "RenderFailed",
          ),
        });
        return;
      }
      const stageRefs: string[] = [];
      try {
        const stages = data.stages.map((stage) => {
          let resource = urls.get(stage.key);
          if (!resource && stage.blob) {
            resource = {
              url: makeUrl(stage.blob),
              refs: 0,
              width: stage.width,
              height: stage.height,
              logicalWidth: stage.logicalWidth,
              logicalHeight: stage.logicalHeight,
              resolutionDpi: stage.resolutionDpi,
            };
            urls.set(stage.key, resource);
          }
          if (!resource)
            throw new RendererError(
              "A rendered preview could not be recovered.",
              "RenderFailed",
            );
          if (stage.width !== undefined) resource.width = stage.width;
          if (stage.height !== undefined) resource.height = stage.height;
          if (stage.logicalWidth !== undefined)
            resource.logicalWidth = stage.logicalWidth;
          if (stage.logicalHeight !== undefined)
            resource.logicalHeight = stage.logicalHeight;
          if (stage.resolutionDpi !== undefined)
            resource.resolutionDpi = stage.resolutionDpi;
          resource.refs += 1;
          stageRefs.push(stage.key);
          return {
            key: stage.key,
            hash: stage.hash,
            url: resource.url,
            width: resource.width,
            height: resource.height,
            logicalWidth: resource.logicalWidth,
            logicalHeight: resource.logicalHeight,
            resolutionDpi: resource.resolutionDpi,
          };
        });
        refs.set(info.targetId, new Set(stageRefs));
        emit({
          ...current,
          status: "success",
          stages,
          histogram: data.histogram ?? [],
        });
      } catch (error) {
        for (const key of stageRefs) releaseKey(key);
        emit({
          ...current,
          status: "error",
          error:
            error instanceof RendererError
              ? error
              : new RendererError("Could not render this image.", "RenderFailed", {
                  cause: error,
                }),
        });
      }
    };
    worker.onerror = () => {
      for (const id of [...pending.keys()]) {
        const info = settleJob(id)!;
        const current = targets.get(info.targetId);
        if (
          current?.status === "pending" &&
          current.requestId === info.requestId &&
          current.revision === info.revision
        )
          emit({
            ...current,
            status: "error",
            error: new RendererError(
              "Image processing failed.",
              "RenderFailed",
            ),
          });
      }
    };
    return worker;
  };

  const releaseTargetResults = (targetId: string) => {
    const stageKeys = refs.get(targetId);
    refs.delete(targetId);
    if (!stageKeys) return;
    for (const key of stageKeys) releaseKey(key);
  };

  const importBlob = (blob: Blob, filename: string, assetId?: string) =>
    Effect.runPromise(
      Effect.tryPromise({
        try: async () => {
          if (disposed) throw new Error("Renderer disposed");
          const bitmap = await createImageBitmap(blob);
          const width = bitmap.width;
          const height = bitmap.height;
          const preview = previewSize(width, height);
          const canvas = document.createElement("canvas");
          canvas.width = preview.width;
          canvas.height = preview.height;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas unavailable");
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
          bitmap.close();
          const sourceHash = await imageHash(
            pixels.data,
            pixels.width,
            pixels.height,
          );
          if (disposed) throw new Error("Renderer disposed");
          const id = assetId && assetId.length > 0 ? assetId : crypto.randomUUID();
          const asset: RendererAsset = {
            id,
            filename,
            sourceHash,
            width,
            height,
            previewWidth: pixels.width,
            previewHeight: pixels.height,
            url: makeUrl(blob),
            pixels,
            blob,
          };
          assets.set(id, asset);
          return asset;
        },
        catch: (error) =>
          new RendererError(
            `Could not open ${filename}.`,
            "ImportFailed",
            { cause: error },
          ),
      }),
    );

  const importFile = (file: File) => {
    if (!file.type.startsWith("image/"))
      return Promise.reject(
        new RendererError(`Skipped ${file.name}: choose an image file.`, "ImportFailed"),
      );
    return importBlob(file, file.name);
  };

  const importUrl = async (url: string, filename: string) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await importBlob(await response.blob(), filename);
    } catch (error) {
      if (error instanceof RendererError) throw error;
      throw new RendererError(
        `Could not load ${filename}.`,
        "ImportFailed",
        { cause: error },
      );
    }
  };

  const submit = (request: RenderRequest) => {
    if (disposed) return;
    const activeJobs: number[] = [];
    for (const target of request.targets) {
      const asset = assets.get(target.assetId);
      // Pin previews this job can reuse before releasing the target's old
      // results, so neither that release nor another target can revoke them
      // while the worker is busy.
      const pinned = asset
        ? stageKeys(
            asset.sourceHash,
            target.steps,
            asset.previewWidth,
            asset.previewHeight,
            asset.width,
            asset.height,
          ).filter((key) => urls.has(key))
        : [];
      for (const key of pinned) urls.get(key)!.refs += 1;
      releaseTargetResults(target.targetId);
      const state: TargetRenderResult = {
        targetId: target.targetId,
        assetId: target.assetId,
        requestId: request.requestId,
        revision: request.revision,
        status: asset ? "pending" : "error",
        stages: [],
        histogram: [],
        ...(!asset && {
          error: new RendererError(
            "The source image is no longer available.",
            "AssetMissing",
          ),
        }),
      };
      emit(state);
      if (!asset) continue;
      const jobId = ++nextJobId;
      pending.set(jobId, {
        targetId: target.targetId,
        assetId: target.assetId,
        requestId: request.requestId,
        revision: request.revision,
        pinned,
      });
      activeJobs.push(jobId);
      workerInstance().postMessage({
        id: jobId,
        targetId: target.targetId,
        requestId: request.requestId,
        revision: request.revision,
        imageId: target.targetId,
        sourceHash: asset.sourceHash,
        pixels: asset.pixels.data,
        width: asset.previewWidth,
        height: asset.previewHeight,
        sourceWidth: asset.width,
        sourceHeight: asset.height,
        steps: [...target.steps],
        known: pinned,
      });
    }
    return activeJobs;
  };

  const releaseTarget = (targetId: string) => {
    releaseTargetResults(targetId);
    targets.delete(targetId);
    for (const [id, info] of pending) {
      if (info.targetId === targetId) settleJob(id);
    }
  };

  const removeAsset = (assetId: string) => {
    const asset = assets.get(assetId);
    if (!asset) return;
    for (const [targetId, result] of targets)
      if (result.assetId === assetId) releaseTarget(targetId);
    assets.delete(assetId);
    revokeUrl(asset.url);
    if (![...assets.values()].some((other) => other.sourceHash === asset.sourceHash))
      worker?.postMessage({ remove: asset.sourceHash });
  };

  const exportAssetWithDetails = (
    assetId: string,
    steps: readonly Step[],
    format: string,
    exportConfig?: ExportStepConfig,
  ): Promise<ExportImageResult> =>
    Effect.runPromise(
      Effect.tryPromise({
        try: async () => {
          const asset = assets.get(assetId);
          if (!asset) throw new Error("Source image is no longer available");
          return await exportImageResult(asset.url, [...steps], format, {
            exportConfig,
            sourceBlob: asset.blob,
          });
        },
        catch: (error) =>
          new RendererError("Could not export image.", "ExportFailed", {
            cause: error,
          }),
      }),
    );

  const exportAsset = (
    assetId: string,
    steps: readonly Step[],
    format: string,
    exportConfig?: ExportStepConfig,
  ) =>
    exportAssetWithDetails(assetId, steps, format, exportConfig).then(
      (res) => res.blob,
    );

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    worker?.terminate();
    worker = undefined;
    for (const asset of assets.values()) revokeUrl(asset.url);
    for (const resource of urls.values()) revokeUrl(resource.url);
    assets.clear();
    targets.clear();
    refs.clear();
    urls.clear();
    pending.clear();
    listeners.clear();
  };

  return {
    assets: () => [...assets.values()],
    getAsset: (assetId: string) => assets.get(assetId),
    getTarget: (targetId: string) => targets.get(targetId),
    subscribe(listener: (result: TargetRenderResult) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    importBlob,
    importFile,
    importFiles(files: readonly File[]) {
      return files.reduce<Promise<RendererAsset[]>>(
        (previous, file) => previous.then(async (result) => [...result, await importFile(file)]),
        Promise.resolve([]),
      );
    },
    importUrl,
    submit,
    releaseTarget,
    removeAsset,
    exportAsset,
    exportAssetWithDetails,
    dispose,
  };
}
