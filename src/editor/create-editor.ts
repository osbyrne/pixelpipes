import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
} from "solid-js";
import { Effect } from "effect";
import { createToaster } from "@ui-sdk/solid/toast";
import { registerShortcut } from "@ui-sdk/solid/shortcuts";
import type { ExportStepConfig, Operation, Step } from "../effects";
import {
  createRenderer,
  RendererError,
  resolveExportFilename,
  stageKeys,
  type RendererAsset,
  type RenderStage,
  type TargetRenderResult,
} from "../runtime";
import {
  ROOT_NODE_ID,
  addChildEffect,
  deleteBranch,
  duplicateVariation,
  getExportNodes,
  getLeaves,
  insertEffectBetween,
  removeStepSplice,
  renderSignature,
  resolveBranchForNode,
  resolveExportStepForNode,
  resolvePath,
  updateEffect,
  type RecipeDocument,
  type RecipeNode,
  type StepPatch,
} from "../model/recipe-tree";
import {
  createImageStore,
  deleteSavedPipelineFromStorage,
  loadActivePipeline,
  loadSavedPipelines,
  loadSessionState,
  parsePipelineJson,
  saveActivePipeline,
  savePipelineToStorage,
  saveSessionState,
  serializePipelineJson,
  type SavedPipeline,
} from "../storage";

import { pwa } from "../lib/pwa";
import {
  extractPastedImageFiles,
  isTextEditableElement,
} from "../lib/clipboard";

export type EditorModal =
  | "add"
  | "export"
  | "pipelines"
  | "help"
  | "settings"
  | "install"
  | null;

export type LoadedImage = {
  id: string;
  filename: string;
  sourceHash: string;
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
  url: string;
};

export type NodeRenderInfo = {
  status: "ready" | "pending" | "error";
  url: string;
  width?: number;
  height?: number;
  logicalWidth?: number;
  logicalHeight?: number;
  resolutionDpi?: number;
  errorMessage?: string;
};

const HISTORY_LIMIT = 50;

function initialSelection(
  doc: RecipeDocument,
  session: ReturnType<typeof loadSessionState>,
): string | null {
  if (session) {
    const sel = session.selectedNodeId;
    if (sel === null) return null;
    if (sel === ROOT_NODE_ID) return session.hasImages ? ROOT_NODE_ID : null;
    return doc.nodes.some((node) => node.id === sel) ? sel : null;
  }
  return doc.nodes.at(-1)?.id ?? null;
}

function imageFromAsset(asset: RendererAsset): LoadedImage {
  return {
    id: asset.id,
    filename: asset.filename,
    sourceHash: asset.sourceHash,
    width: asset.width,
    height: asset.height,
    previewWidth: asset.previewWidth,
    previewHeight: asset.previewHeight,
    url: asset.url,
  };
}

function targetKey(imageId: string, leafId: string): string {
  return `${imageId}:${leafId}`;
}

export function createEditor() {
  const initialDoc = loadActivePipeline();
  const initialSession = loadSessionState();
  const [document, setDocument] = createSignal<RecipeDocument>(initialDoc);
  const [savedPipelines, setSavedPipelines] = createSignal<SavedPipeline[]>(
    loadSavedPipelines(),
  );
  const [images, setImages] = createSignal<LoadedImage[]>([]);
  const [restoringImages, setRestoringImages] = createSignal<boolean>(
    initialSession?.hasImages === true && typeof indexedDB !== "undefined",
  );
  const [activeImageId, setActiveImageId] = createSignal<string>(
    initialSession?.activeImageId ?? "",
  );
  const [selectedNodeId, setSelectedNodeId] = createSignal<string | null>(
    initialSelection(initialDoc, initialSession),
  );
  const [targetResults, setTargetResults] = createSignal<
    Record<string, TargetRenderResult>
  >({});
  const [undoStack, setUndoStack] = createSignal<RecipeDocument[]>([]);
  const [redoStack, setRedoStack] = createSignal<RecipeDocument[]>([]);

  const [modal, setModal] = createSignal<EditorModal>(null);
  const [addParentId, setAddParentId] = createSignal<string | null>(null);
  const [query, setQuery] = createSignal("");
  const [exportFormat, setExportFormat] = createSignal("image/png");
  const [exporting, setExporting] = createSignal(false);
  const [importing, setImporting] = createSignal(false);

  const toaster = createToaster({ duration: 3500 });
  const renderer = createRenderer();
  const imageStore = createImageStore();
  let revision = 0;
  let requestId = 0;
  let nextImageOrder = 0;
  let disposed = false;
  let gestureActive = false;
  let renderTimer: ReturnType<typeof setTimeout> | undefined;
  let importQueue = Promise.resolve();
  let fileInput: HTMLInputElement | undefined;
  const targetSignatures = new Map<string, string>();

  const notify = (text: string) => {
    toaster.success(text);
  };

  const persist = (next: RecipeDocument) =>
    Effect.runPromise(
      Effect.try({
        try: () => {
          if (!saveActivePipeline(next)) {
            throw new Error("Storage is unavailable");
          }
        },
        catch: () => new Error("Storage is unavailable"),
      }),
    ).catch(() => notify("Could not save to this browser."));

  // Derived document queries
  const nodeById = createMemo(
    () => new Map(document().nodes.map((node) => [node.id, node])),
  );
  const leaves = createMemo(() => getLeaves(document()));
  const activeImage = createMemo(
    () => images().find((img) => img.id === activeImageId()) ?? images()[0],
  );
  const selectedNode = createMemo<RecipeNode | undefined>(() => {
    const sel = selectedNodeId();
    return sel && sel !== ROOT_NODE_ID ? nodeById().get(sel) : undefined;
  });

  const exportNodeId = createMemo<string>(
    () => selectedNodeId() ?? leaves()[0]?.id ?? ROOT_NODE_ID,
  );

  const exportNodes = createMemo<RecipeNode[]>(() => getExportNodes(document()));

  const activeExportStep = createMemo<RecipeNode | null>(() =>
    resolveExportStepForNode(document(), exportNodeId()),
  );

  const exportSteps = createMemo<Step[]>(() => {
    const path = resolvePath(document(), exportNodeId());
    return path ? path.steps : [];
  });

  const stagesByImage = createMemo(() => {
    const byImage = new Map<string, Map<string, RenderStage>>();
    for (const result of Object.values(targetResults())) {
      if (result.status !== "success") continue;
      let map = byImage.get(result.assetId);
      if (!map) {
        map = new Map();
        byImage.set(result.assetId, map);
      }
      for (const stage of result.stages) map.set(stage.key, stage);
    }
    return byImage;
  });

  const busy = createMemo(() =>
    Object.values(targetResults()).some((result) => result.status === "pending"),
  );

  const getNodeRender = (
    image: LoadedImage,
    nodeId: string,
  ): NodeRenderInfo => {
    if (nodeId === ROOT_NODE_ID) {
      return {
        status: "ready",
        url: image.url,
        width: image.previewWidth,
        height: image.previewHeight,
        logicalWidth: image.width,
        logicalHeight: image.height,
      };
    }
    const doc = document();
    const path = resolvePath(doc, nodeId);
    if (!path || path.steps.length === 0) {
      return {
        status: "ready",
        url: image.url,
        width: image.previewWidth,
        height: image.previewHeight,
        logicalWidth: image.width,
        logicalHeight: image.height,
      };
    }
    const keys = stageKeys(
      image.sourceHash,
      path.steps,
      image.previewWidth,
      image.previewHeight,
      image.width,
      image.height,
    );
    const finalKey = keys[keys.length - 1];
    const cached = stagesByImage().get(image.id)?.get(finalKey);
    if (cached) {
      return {
        status: "ready",
        url: cached.url,
        width: cached.width,
        height: cached.height,
        logicalWidth: cached.logicalWidth,
        logicalHeight: cached.logicalHeight,
        resolutionDpi: cached.resolutionDpi,
      };
    }
    // Check if a leaf covering this node errored.
    const branch = resolveBranchForNode(doc, nodeId);
    if (branch) {
      const result = targetResults()[targetKey(image.id, branch.id)];
      if (result?.status === "error") {
        return {
          status: "error",
          url: "",
          errorMessage: result.error?.message ?? "Could not render this image.",
        };
      }
    }
    return { status: "pending", url: "" };
  };

  // Sync rendered targets for every (image, leaf) pair.
  const syncRenderer = (doc: RecipeDocument, loaded: LoadedImage[]) => {
    if (disposed) return;
    const allLeaves = getLeaves(doc);
    const desired = new Set<string>();
    const toSubmit: {
      targetId: string;
      assetId: string;
      steps: readonly Step[];
    }[] = [];

    for (const image of loaded) {
      for (const leaf of allLeaves) {
        const path = resolvePath(doc, leaf.id);
        if (!path) continue;
        const id = targetKey(image.id, leaf.id);
        desired.add(id);
        const signature = renderSignature(image.sourceHash, path.steps);
        if (targetSignatures.get(id) === signature) continue;
        targetSignatures.set(id, signature);
        toSubmit.push({
          targetId: id,
          assetId: image.id,
          steps: path.steps,
        });
      }
    }

    // Submit new/updated targets first so shared prefix stage URLs stay pinned.
    if (toSubmit.length > 0) {
      renderer.submit({
        requestId: ++requestId,
        revision: ++revision,
        targets: toSubmit,
      });
    }

    // Release targets that are no longer leaves or belong to removed images.
    const removedIds: string[] = [];
    for (const id of [...targetSignatures.keys()]) {
      if (desired.has(id)) continue;
      renderer.releaseTarget(id);
      targetSignatures.delete(id);
      removedIds.push(id);
    }
    if (removedIds.length > 0) {
      setTargetResults((prev) => {
        const next = { ...prev };
        for (const id of removedIds) delete next[id];
        return next;
      });
    }
  };

  const scheduleSync = (immediate = false) => {
    clearTimeout(renderTimer);
    if (immediate) {
      syncRenderer(document(), images());
      return;
    }
    renderTimer = setTimeout(() => {
      syncRenderer(document(), images());
    }, 32);
  };

  renderer.subscribe((result) => {
    if (disposed) return;
    setTargetResults((prev) => ({ ...prev, [result.targetId]: result }));
    if (result.status === "error") {
      notify(
        "Could not render this image. Try removing it and importing it again.",
      );
    }
  });

  createEffect(
    () => [document(), images()] as const,
    () => {
      scheduleSync(!gestureActive);
    },
  );

  // History & document mutations
  const commit = (next: RecipeDocument, recordHistory = true) => {
    if (recordHistory) {
      gestureActive = false;
      setUndoStack((stack) => [
        ...stack.slice(-(HISTORY_LIMIT - 1)),
        structuredClone(document()),
      ]);
      setRedoStack([]);
    }
    setDocument(next);
    persist(next);
  };

  const checkpoint = () => {
    if (gestureActive) return;
    gestureActive = true;
    setUndoStack((stack) => [
      ...stack.slice(-(HISTORY_LIMIT - 1)),
      structuredClone(document()),
    ]);
    setRedoStack([]);
  };

  const endGesture = () => {
    gestureActive = false;
  };

  const clampSelection = (nextDoc: RecipeDocument) => {
    const sel = selectedNodeId();
    if (
      sel !== null &&
      sel !== ROOT_NODE_ID &&
      !nextDoc.nodes.some((node) => node.id === sel)
    ) {
      setSelectedNodeId(nextDoc.nodes.at(-1)?.id ?? null);
    }
  };

  const undo = () => {
    const stack = undoStack();
    if (!stack.length) return;
    gestureActive = false;
    const previous = stack[stack.length - 1];
    setRedoStack((redo) => [...redo, structuredClone(document())]);
    setUndoStack(stack.slice(0, -1));
    setDocument(previous);
    clampSelection(previous);
    persist(previous);
  };

  const redo = () => {
    const stack = redoStack();
    if (!stack.length) return;
    gestureActive = false;
    const next = stack[stack.length - 1];
    setUndoStack((undo) => [
      ...undo.slice(-(HISTORY_LIMIT - 1)),
      structuredClone(document()),
    ]);
    setRedoStack(stack.slice(0, -1));
    setDocument(next);
    clampSelection(next);
    persist(next);
  };

  const selectNode = (nodeId: string, imageId?: string) => {
    if (imageId) setActiveImageId(imageId);
    setSelectedNodeId(nodeId);
  };

  const clearSelection = () => {
    setSelectedNodeId(null);
  };

  const addEffect = (type: Operation, parentId?: string) => {
    const targetParent =
      parentId ?? addParentId() ?? selectedNodeId() ?? ROOT_NODE_ID;
    const nodeId = crypto.randomUUID();
    const stepId = crypto.randomUUID();
    const next = addChildEffect(document(), targetParent, type, nodeId, stepId);
    if (next === document()) return;
    commit(next);
    setSelectedNodeId(nodeId);
    setAddParentId(null);
    setModal(null);
  };

  const insertBetween = (
    parentId: string,
    childId: string,
    type: Operation,
  ) => {
    const nodeId = crypto.randomUUID();
    const stepId = crypto.randomUUID();
    const next = insertEffectBetween(
      document(),
      parentId,
      childId,
      type,
      nodeId,
      stepId,
    );
    if (next === document()) return;
    commit(next);
    setSelectedNodeId(nodeId);
  };

  const duplicateNode = (nodeId = selectedNodeId()) => {
    if (!nodeId || nodeId === ROOT_NODE_ID) return;
    const newNodeId = crypto.randomUUID();
    const next = duplicateVariation(
      document(),
      nodeId,
      newNodeId,
      crypto.randomUUID(),
    );
    if (next === document()) return;
    commit(next);
    setSelectedNodeId(newNodeId);
  };

  const updateNode = (
    nodeId: string,
    patch: StepPatch,
  ) => {
    if (nodeId === ROOT_NODE_ID) return;
    const next = updateEffect(document(), nodeId, patch);
    commit(next, !gestureActive);
  };

  const removeStep = (nodeId: string) => {
    const result = removeStepSplice(document(), nodeId);
    if (result.document === document()) return;
    commit(result.document);
    if (selectedNodeId() === nodeId) setSelectedNodeId(null);
  };

  const removeBranch = (nodeId = selectedNodeId()) => {
    if (!nodeId || nodeId === ROOT_NODE_ID) return;
    const result = deleteBranch(document(), nodeId);
    if (result.document === document()) return;
    commit(result.document);
    setSelectedNodeId(result.selectedId);
  };

  // Image lifecycle & local persistence
  const persistSession = (
    nextImages = images(),
    nextActiveId = activeImageId(),
    nextSelectedId = selectedNodeId(),
  ) => {
    saveSessionState({
      activeImageId: nextActiveId,
      selectedNodeId: nextSelectedId,
      hasImages: nextImages.length > 0,
      imageIds: nextImages.map((img) => img.id),
    });
  };

  createEffect(
    () =>
      [restoringImages(), images(), activeImageId(), selectedNodeId()] as const,
    ([restoring, currentImages, currentActiveId, currentSelectedId]) => {
      if (restoring) return;
      persistSession(currentImages, currentActiveId, currentSelectedId);
    },
  );

  const restoreSavedImages = () => {
    if (typeof indexedDB === "undefined") {
      setRestoringImages(false);
      return;
    }
    const allowedIds =
      initialSession?.imageIds !== undefined
        ? new Set(initialSession.imageIds)
        : null;
    importQueue = importQueue.then(async () => {
      try {
        const stored = await imageStore.loadImages();
        if (disposed) return;
        const activeRecords = stored.filter((record) => {
          if (allowedIds && !allowedIds.has(record.id)) {
            void imageStore.deleteImage(record.id).catch(() => {});
            return false;
          }
          return true;
        });
        if (!activeRecords.length) {
          if (selectedNodeId() === ROOT_NODE_ID) setSelectedNodeId(null);
          return;
        }
        const restored: LoadedImage[] = [];
        for (const record of activeRecords) {
          if (disposed) return;
          nextImageOrder = Math.max(nextImageOrder, record.order + 1);
          try {
            const blob = new Blob([record.data], {
              type: record.type || "image/png",
            });
            const asset = await renderer.importBlob(
              blob,
              record.filename,
              record.id,
            );
            if (disposed) {
              renderer.removeAsset(asset.id);
              return;
            }
            restored.push(imageFromAsset(asset));
          } catch {
            void imageStore.deleteImage(record.id).catch(() => {});
          }
        }
        if (disposed) return;
        if (restored.length > 0) {
          setImages((current) => [...restored, ...current]);
          const wanted = activeImageId();
          if (!restored.some((img) => img.id === wanted)) {
            setActiveImageId(restored[0].id);
          }
        } else if (selectedNodeId() === ROOT_NODE_ID) {
          setSelectedNodeId(null);
        }
      } catch {
        // IndexedDB unavailable — continue gracefully without persisted images.
      } finally {
        if (!disposed) setRestoringImages(false);
      }
    });
  };

  restoreSavedImages();

  const importAsset = async (load: () => Promise<RendererAsset>) => {
    try {
      const asset = await load();
      if (disposed) {
        renderer.removeAsset(asset.id);
        return;
      }
      const order = nextImageOrder++;
      const nextImages = [...images(), imageFromAsset(asset)];
      setImages(nextImages);
      setActiveImageId(asset.id);
      persistSession(nextImages, asset.id, selectedNodeId());
      try {
        const data = await asset.blob.arrayBuffer();
        if (disposed || !renderer.getAsset(asset.id)) return;
        await imageStore.saveImageData({
          id: asset.id,
          filename: asset.filename,
          type: asset.blob.type || "image/png",
          data,
          order,
        });
      } catch {
        notify("Could not save image locally in this browser.");
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not open image.");
    }
  };

  const importFiles = (files: FileList | File[] | null) => {
    const batch = Array.from(files || []);
    if (!batch.length) return Promise.resolve();
    importQueue = importQueue.then(async () => {
      setImporting(true);
      try {
        for (const file of batch) {
          if (disposed) return;
          await importAsset(() => renderer.importFile(file));
        }
      } finally {
        setImporting(false);
      }
    });
    return importQueue;
  };

  const removeImage = (id: string) => {
    renderer.removeAsset(id);
    for (const key of [...targetSignatures.keys()]) {
      if (key.startsWith(`${id}:`)) targetSignatures.delete(key);
    }
    setTargetResults((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next)) {
        if (key.startsWith(`${id}:`)) delete next[key];
      }
      return next;
    });
    const remaining = images().filter((image) => image.id !== id);
    const nextActiveId =
      activeImageId() === id ? (remaining[0]?.id ?? "") : activeImageId();
    const nextSelectedId =
      remaining.length === 0 && selectedNodeId() === ROOT_NODE_ID
        ? null
        : selectedNodeId();
    setImages(remaining);
    if (nextActiveId !== activeImageId()) setActiveImageId(nextActiveId);
    if (nextSelectedId !== selectedNodeId()) setSelectedNodeId(nextSelectedId);
    // Synchronously update session manifest before kicking off async IDB delete
    // so an immediate tab close or reload never resurrects the deleted image.
    persistSession(remaining, nextActiveId, nextSelectedId);
    void imageStore.deleteImage(id).catch(() => {});
  };

  // Saved pipelines (browser storage as JSON + JSON import/export)
  const openPipelinesDialog = () => {
    setSavedPipelines(loadSavedPipelines());
    setModal("pipelines");
  };

  const savePipeline = (name: string) => {
    const current = document();
    const result = savePipelineToStorage(name, current);
    if (current.name !== result.entry.name) {
      const renamed: RecipeDocument = { ...current, name: result.entry.name };
      setDocument(renamed);
      void persist(renamed);
    }
    setSavedPipelines(result.list);
    notify(
      result.saved
        ? `Saved pipeline “${result.entry.name}”.`
        : "Could not save pipeline to this browser.",
    );
    return result;
  };

  const loadSavedPipeline = (id: string) => {
    const entry = savedPipelines().find((item) => item.id === id);
    if (!entry) return false;
    const loaded = structuredClone(entry.document);
    commit(loaded);
    setSelectedNodeId(loaded.nodes.at(-1)?.id ?? null);
    setModal(null);
    notify(`Loaded pipeline “${entry.name}”.`);
    return true;
  };

  const deleteSavedPipeline = (id: string) => {
    const result = deleteSavedPipelineFromStorage(id);
    setSavedPipelines(result.list);
    notify(
      result.saved
        ? "Deleted saved pipeline."
        : "Could not update saved pipelines in this browser.",
    );
  };

  const exportPipelineJson = (doc: RecipeDocument = document()) => {
    const json = serializePipelineJson(doc);
    const blob = new Blob([json], { type: "application/json" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = globalThis.document.createElement("a");
    anchor.href = objectUrl;
    const slug = doc.name
      .replace(/[^a-z0-9-]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase();
    anchor.download = `${slug || "pixelpipes"}-pipeline.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    notify("Pipeline JSON downloaded.");
  };

  const importPipelineJson = (raw: string) => {
    const parsed = parsePipelineJson(raw);
    if (!parsed) {
      notify("Could not load pipeline: invalid JSON format.");
      return false;
    }
    commit(parsed);
    setSelectedNodeId(parsed.nodes.at(-1)?.id ?? null);
    setModal(null);
    notify(`Loaded pipeline “${parsed.name}”.`);
    return true;
  };

  const bindFileInput = (element: HTMLInputElement) => {
    fileInput = element;
  };
  const openImport = () => fileInput?.click();

  const openAddDialog = (parentId?: string) => {
    setAddParentId(parentId ?? null);
    setQuery("");
    setModal("add");
  };

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const anchor = globalThis.document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  };

  // Export active (or specified) image at full resolution using the target node's path & export config.
  const exportImage = async (
    options: {
      nodeId?: string;
      imageId?: string;
      format?: string;
      exportConfig?: ExportStepConfig;
      closeModal?: boolean;
      silent?: boolean;
    } = {},
  ) => {
    const image = options.imageId
      ? images().find((img) => img.id === options.imageId)
      : activeImage();
    if (!image) {
      if (!options.silent) notify("Import an image to export.");
      return;
    }
    const doc = document();
    const targetNode = options.nodeId ?? exportNodeId();
    const path = resolvePath(doc, targetNode);
    const steps = path ? path.steps : [];
    const stepConfig =
      options.exportConfig ??
      resolveExportStepForNode(doc, targetNode)?.step.exportConfig;
    const format = stepConfig?.format ?? options.format ?? exportFormat();
    setExporting(true);
    try {
      const result = await renderer.exportAssetWithDetails(
        image.id,
        steps,
        format,
        stepConfig,
      );
      let filename: string;
      if (stepConfig) {
        filename = resolveExportFilename(stepConfig, {
          sourceFilename: image.filename,
          pipelineName: doc.name,
          width: result.width,
          height: result.height,
        });
      } else {
        const slug = doc.name
          .replace(/[^a-z0-9-]/gi, "-")
          .toLowerCase();
        const ext =
          format === "image/jpeg"
            ? "jpg"
            : format === "image/webp"
              ? "webp"
              : "png";
        filename = `${slug || "pixelpipes"}.${ext}`;
      }
      triggerBlobDownload(result.blob, filename);
      if (options.closeModal !== false) setModal(null);
      if (!options.silent) notify(`Exported ${filename}.`);
    } catch (error) {
      if (!options.silent) {
        notify(
          error instanceof RendererError
            ? error.message
            : "Export failed. Try a smaller image.",
        );
      }
    } finally {
      setExporting(false);
    }
  };

  const exportAllImages = async (nodeId = exportNodeId()) => {
    const loaded = images();
    if (!loaded.length) {
      notify("Import an image to export.");
      return;
    }
    for (const img of loaded) {
      await exportImage({
        nodeId,
        imageId: img.id,
        closeModal: false,
        silent: true,
      });
    }
    setModal(null);
    notify(
      loaded.length === 1
        ? "Your image has been exported."
        : `Exported ${loaded.length} images.`,
    );
  };

  const exportAllExportNodes = async () => {
    const loaded = images();
    const nodes = exportNodes();
    if (!loaded.length || !nodes.length) return;
    let count = 0;
    for (const img of loaded) {
      for (const node of nodes) {
        await exportImage({
          nodeId: node.id,
          imageId: img.id,
          exportConfig: node.step.exportConfig,
          closeModal: false,
          silent: true,
        });
        count++;
      }
    }
    setModal(null);
    notify(`Exported ${count} ${count === 1 ? "file" : "files"}.`);
  };

  onSettled(() => {
    const notInInput = () => {
      const el = globalThis.document?.activeElement;
      return !(el instanceof HTMLElement && el.matches("input,textarea,select"));
    };
    const isApple =
      typeof navigator !== "undefined" &&
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

    const cleanups = [
      registerShortcut("mod+z", undo, {
        description: "Undo",
        when: notInInput,
      }),
      registerShortcut("mod+shift+z", redo, {
        description: "Redo",
        when: notInInput,
      }),
      registerShortcut("mod+o", openImport, {
        description: "Import images",
        when: notInInput,
      }),
      registerShortcut("mod+k", () => openAddDialog(), {
        description: "Add an effect",
        when: notInInput,
      }),
      registerShortcut("mod+s", openPipelinesDialog, {
        description: "Save or load pipeline",
        when: notInInput,
      }),
    ];
    if (isApple) {
      cleanups.push(
        registerShortcut("ctrl+z", undo, { when: notInInput }),
        registerShortcut("ctrl+shift+z", redo, { when: notInInput }),
      );
    }

    cleanups.push(
      pwa.onAppInstalled(() => {
        if (modal() === "install") setModal(null);
        notify("Pixelpipes installed.");
      }),
    );

    if (typeof window !== "undefined") {
      const onPaste = (event: ClipboardEvent) => {
        if (
          disposed ||
          isTextEditableElement(event.target) ||
          isTextEditableElement(globalThis.document?.activeElement ?? null)
        ) {
          return;
        }
        const pasted = extractPastedImageFiles(
          event.clipboardData,
          images().map((img) => img.filename),
        );
        if (!pasted.length) return;
        event.preventDefault();
        void importFiles(pasted).then(() => {
          if (!disposed) {
            notify(
              pasted.length === 1
                ? `Pasted ${pasted[0].name}.`
                : `Pasted ${pasted.length} images.`,
            );
          }
        });
      };
      window.addEventListener("paste", onPaste);
      cleanups.push(() => window.removeEventListener("paste", onPaste));

      const launchQueue = (
        window as Window & {
          launchQueue?: {
            setConsumer(
              consumer: (launchParams: {
                files?: ReadonlyArray<{ getFile(): Promise<File> }>;
              }) => void | Promise<void>,
            ): void;
          };
        }
      ).launchQueue;
      launchQueue?.setConsumer(async (launchParams) => {
        if (!launchParams.files?.length || disposed) return;
        const files = await Promise.all(
          launchParams.files.map((handle) => handle.getFile()),
        );
        if (!disposed && files.length > 0) {
          void importFiles(files);
        }
      });
    }

    return () => {
      disposed = true;
      clearTimeout(renderTimer);
      for (const unregister of cleanups) unregister();
      toaster.dismiss();
      renderer.dispose();
      imageStore.close();
    };
  });

  const exportPreviewRender = createMemo(() => {
    const image = activeImage();
    if (!image) return undefined;
    return getNodeRender(image, exportNodeId());
  });

  const exportPreviewUrl = createMemo(() => {
    const image = activeImage();
    if (!image) return "";
    return exportPreviewRender()?.url || image.url;
  });

  return {
    document,
    savedPipelines,
    nodeById,
    leaves,
    exportNodes,
    activeExportStep,
    images,
    restoringImages,
    activeImage,
    activeImageId,
    setActiveImageId,
    selectedNodeId,
    selectedNode,
    selectNode,
    clearSelection,
    exportNodeId,
    exportSteps,
    exportPreviewRender,
    exportPreviewUrl,
    getNodeRender,
    busy,
    undoStack,
    redoStack,
    checkpoint,
    endGesture,
    undo,
    redo,
    addEffect,
    insertBetween,
    duplicateNode,
    updateNode,
    removeStep,
    removeBranch,
    importFiles,
    removeImage,
    importing,
    exporting,
    exportFormat,
    setExportFormat,
    exportImage,
    exportAllImages,
    exportAllExportNodes,
    openPipelinesDialog,
    savePipeline,
    loadSavedPipeline,
    deleteSavedPipeline,
    exportPipelineJson,
    importPipelineJson,
    modal,
    setModal,
    openAddDialog,
    query,
    setQuery,
    toaster,
    notify,
    bindFileInput,
    openImport,
  };
}

export type Editor = ReturnType<typeof createEditor>;
