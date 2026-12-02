import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
} from "solid-js";
import { Effect } from "effect";
import { createToaster } from "@ui-sdk/solid/toast";
import { registerShortcut } from "@ui-sdk/solid/shortcuts";
import type { Operation, Step } from "../effects";
import {
  createRenderer,
  RendererError,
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
  emptyRecipeDocument,
  getLeaves,
  insertEffectBetween,
  migrateLegacyLinearProject,
  removeStepSplice,
  renderSignature,
  resolveBranchForNode,
  resolvePath,
  updateEffect,
  validateRecipeDocument,
  type RecipeDocument,
  type RecipeNode,
} from "../model/recipe-tree";

export type EditorModal = "add" | "export" | "help" | "settings" | null;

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
  errorMessage?: string;
};

const STORAGE_KEY = "pixelpipes-project-v2";
const LEGACY_STORAGE_KEY = "pixelpipes-project-v1";
const HISTORY_LIMIT = 50;

function loadDocument(): RecipeDocument {
  if (typeof localStorage === "undefined") return emptyRecipeDocument();
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsed = validateRecipeDocument(JSON.parse(rawV2));
      if (parsed) return parsed;
    }
    const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawV1) {
      const migrated = migrateLegacyLinearProject(JSON.parse(rawV1));
      if (migrated) return migrated;
    }
  } catch {
    // Fall back to empty recipe on corrupt storage.
  }
  return emptyRecipeDocument();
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
  const initialDoc = loadDocument();
  const [document, setDocument] = createSignal<RecipeDocument>(initialDoc);
  const [images, setImages] = createSignal<LoadedImage[]>([]);
  const [activeImageId, setActiveImageId] = createSignal<string>("");
  const [selectedNodeId, setSelectedNodeId] = createSignal<string | null>(
    initialDoc.nodes.at(-1)?.id ?? null,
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
  let revision = 0;
  let requestId = 0;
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
        try: () => localStorage.setItem(STORAGE_KEY, JSON.stringify(next)),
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
      return { status: "ready", url: image.url };
    }
    const doc = document();
    const path = resolvePath(doc, nodeId);
    if (!path || path.steps.length === 0) {
      return { status: "ready", url: image.url };
    }
    const keys = stageKeys(
      image.sourceHash,
      path.steps,
      image.previewWidth,
      image.previewHeight,
    );
    const finalKey = keys[keys.length - 1];
    const cached = stagesByImage().get(image.id)?.get(finalKey);
    if (cached) {
      return { status: "ready", url: cached.url };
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
    patch: Partial<Pick<Step, "enabled" | "value" | "color" | "alphaThreshold">>,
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

  // Image lifecycle
  const importAsset = async (load: () => Promise<RendererAsset>) => {
    try {
      const asset = await load();
      if (disposed) {
        renderer.removeAsset(asset.id);
        return;
      }
      setImages((list) => [...list, imageFromAsset(asset)]);
      setActiveImageId(asset.id);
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
    setImages(remaining);
    if (activeImageId() === id) {
      setActiveImageId(remaining[0]?.id ?? "");
    }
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

  // Export active image at full resolution using the target node's path.
  const exportImage = async (
    options: { nodeId?: string; format?: string; closeModal?: boolean } = {},
  ) => {
    const image = activeImage();
    if (!image) {
      notify("Import an image to export.");
      return;
    }
    const targetNode = options.nodeId ?? exportNodeId();
    const path = resolvePath(document(), targetNode);
    const steps = path ? path.steps : [];
    const format = options.format ?? exportFormat();
    setExporting(true);
    try {
      const blob = await renderer.exportAsset(image.id, steps, format);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = globalThis.document.createElement("a");
      anchor.href = objectUrl;
      const slug = document()
        .name.replace(/[^a-z0-9-]/gi, "-")
        .toLowerCase();
      anchor.download = `${slug || "pixelpipes"}.${format === "image/png" ? "png" : "jpg"}`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      if (options.closeModal !== false) setModal(null);
      notify("Your image has been exported.");
    } catch (error) {
      notify(
        error instanceof RendererError
          ? error.message
          : "Export failed. Try a smaller image.",
      );
    } finally {
      setExporting(false);
    }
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
    ];
    if (isApple) {
      cleanups.push(
        registerShortcut("ctrl+z", undo, { when: notInInput }),
        registerShortcut("ctrl+shift+z", redo, { when: notInInput }),
      );
    }

    return () => {
      disposed = true;
      clearTimeout(renderTimer);
      for (const unregister of cleanups) unregister();
      toaster.dismiss();
      renderer.dispose();
    };
  });

  const exportPreviewUrl = createMemo(() => {
    const image = activeImage();
    if (!image) return "";
    return getNodeRender(image, exportNodeId()).url || image.url;
  });

  return {
    document,
    nodeById,
    leaves,
    images,
    activeImage,
    activeImageId,
    setActiveImageId,
    selectedNodeId,
    selectedNode,
    selectNode,
    clearSelection,
    exportSteps,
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
