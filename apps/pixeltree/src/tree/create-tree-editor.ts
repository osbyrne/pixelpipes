import { createMemo, createSignal, onSettled } from "solid-js";
import { Effect } from "effect";
import { definitions, type Operation, type Step } from "@pixel/effects";
import {
  createRenderer,
  RendererError,
  type RendererAsset,
  type TargetRenderResult,
} from "@pixel/image-runtime";
import {
  addChildEffect,
  deleteBranch,
  duplicateVariation,
  emptyTree,
  removeSource,
  resolvePath,
  renderSignature,
  validateTreeDocument,
  updateEffect,
  type TreeDocument,
  type TreeNode,
} from "./model";

const STORAGE_KEY = "pixeltree-project-v1";
const HISTORY_LIMIT = 50;

function loadDocument(): TreeDocument {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? validateTreeDocument(JSON.parse(raw)) ?? emptyTree() : emptyTree();
  } catch {
    return emptyTree();
  }
}

export function createTreeEditor() {
  const [document, setDocument] = createSignal(loadDocument());
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [sourceAssets, setSourceAssets] = createSignal<
    Record<string, RendererAsset>
  >({});
  const [renderResults, setRenderResults] = createSignal<
    Record<string, TargetRenderResult>
  >({});
  const [toast, setToast] = createSignal("");
  const [undoStack, setUndoStack] = createSignal<TreeDocument[]>([]);
  const [redoStack, setRedoStack] = createSignal<TreeDocument[]>([]);
  const [importing, setImporting] = createSignal(false);
  const [exporting, setExporting] = createSignal(false);
  const renderer = createRenderer();
  const nodes = createMemo(() => document().nodes);
  const nodeById = createMemo(
    () => new Map(document().nodes.map((node) => [node.id, node])),
  );
  const selectedNode = createMemo(() =>
    selectedId() ? nodeById().get(selectedId()!) : undefined,
  );
  let revision = 0;
  let requestId = 0;
  let gestureActive = false;
  let toastTimer: ReturnType<typeof setTimeout>;
  const targetSignatures = new Map<string, string>();

  const notify = (message: string) => {
    setToast(message);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(""), 3500);
  };
  const persist = (next: TreeDocument) =>
    Effect.runPromise(
      Effect.try({
        try: () => localStorage.setItem(STORAGE_KEY, JSON.stringify(next)),
        catch: () => new Error("Storage is unavailable"),
      }),
    ).catch(() => notify("Could not save this tree in your browser."));

  const renderDocument = (
    next: TreeDocument,
    assetsBySource = sourceAssets(),
  ) => {
    const targets = [] as {
      targetId: string;
      assetId: string;
      steps: readonly Step[];
    }[];
    const seen = new Set<string>();
    for (const node of next.nodes) {
      if (node.kind !== "effect") continue;
      seen.add(node.id);
      const path = resolvePath(next, node.id);
      const asset = path && assetsBySource[path.sourceId];
      if (!path || !asset) {
        renderer.releaseTarget(node.id);
        targetSignatures.delete(node.id);
        setRenderResults((results) => {
          const copy = { ...results };
          delete copy[node.id];
          return copy;
        });
        continue;
      }
      const signature = renderSignature(asset.sourceHash, path.steps);
      if (targetSignatures.get(node.id) === signature) continue;
      targetSignatures.set(node.id, signature);
      targets.push({
        targetId: node.id,
        assetId: asset.id,
        steps: path.steps,
      });
    }
    for (const targetId of [...targetSignatures.keys()]) {
      if (seen.has(targetId)) continue;
      renderer.releaseTarget(targetId);
      targetSignatures.delete(targetId);
      setRenderResults((results) => {
        const copy = { ...results };
        delete copy[targetId];
        return copy;
      });
    }
    if (targets.length) {
      renderer.submit({
        requestId: ++requestId,
        revision: ++revision,
        targets,
      });
    }
  };

  renderer.subscribe((result) => {
    setRenderResults((results) => ({ ...results, [result.targetId]: result }));
  });

  const commit = (next: TreeDocument, history = true) => {
    if (history && !gestureActive) {
      setUndoStack((stack) => [
        ...stack.slice(-(HISTORY_LIMIT - 1)),
        structuredClone(document()),
      ]);
      setRedoStack([]);
    }
    setDocument(next);
    persist(next);
    renderDocument(next);
  };

  const clearHistory = () => {
    setUndoStack([]);
    setRedoStack([]);
    gestureActive = false;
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
  const undo = () => {
    const stack = undoStack();
    if (!stack.length) return;
    gestureActive = false;
    const previous = stack.at(-1)!;
    setRedoStack((redo) => [...redo, structuredClone(document())]);
    setUndoStack(stack.slice(0, -1));
    setDocument(previous);
    persist(previous);
    renderDocument(previous);
  };
  const redo = () => {
    const stack = redoStack();
    if (!stack.length) return;
    gestureActive = false;
    const next = stack.at(-1)!;
    setUndoStack((undo) => [
      ...undo.slice(-(HISTORY_LIMIT - 1)),
      structuredClone(document()),
    ]);
    setRedoStack(stack.slice(0, -1));
    setDocument(next);
    persist(next);
    renderDocument(next);
  };

  const importFiles = async (fileList: FileList | File[] | null) => {
    if (importing()) return;
    setImporting(true);
    const addedSources: TreeDocument["sources"] = [];
    const addedNodes: TreeNode[] = [];
    const assets = { ...sourceAssets() };
    for (const file of Array.from(fileList || [])) {
      try {
        const asset = await renderer.importFile(file);
        const sourceId = crypto.randomUUID();
        addedSources.push({ id: sourceId, filename: file.name });
        addedNodes.push({
          id: crypto.randomUUID(),
          kind: "source",
          sourceId,
        });
        assets[sourceId] = asset;
      } catch (error) {
        notify(error instanceof Error ? error.message : `Could not open ${file.name}.`);
      }
    }
    if (addedSources.length) {
      const next = {
        ...document(),
        sources: [...document().sources, ...addedSources],
        nodes: [...document().nodes, ...addedNodes],
      };
      clearHistory();
      setSourceAssets(assets);
      setSelectedId(addedNodes.at(-1)?.id ?? null);
      setDocument(next);
      persist(next);
      renderDocument(next, assets);
    }
    setImporting(false);
  };

  const relinkSource = async (sourceId: string, file?: File) => {
    if (!file) return;
    try {
      const asset = await renderer.importFile(file);
      const nextAssets = { ...sourceAssets(), [sourceId]: asset };
      const next = {
        ...document(),
        sources: document().sources.map((source) =>
          source.id === sourceId ? { ...source, filename: file.name } : source,
        ),
      };
      clearHistory();
      setSourceAssets(nextAssets);
      setDocument(next);
      persist(next);
      renderDocument(next, nextAssets);
      notify(`Relinked ${file.name}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not relink image.");
    }
  };

  const removeSourceAsset = (sourceId: string) => {
    const asset = sourceAssets()[sourceId];
    if (asset) renderer.removeAsset(asset.id);
    const nextAssets = { ...sourceAssets() };
    delete nextAssets[sourceId];
    setSourceAssets(nextAssets);
    const next = removeSource(document(), sourceId);
    clearHistory();
    setDocument(next);
    setSelectedId(null);
    persist(next);
    renderDocument(next, nextAssets);
  };

  const addChild = (type: Operation) => {
    const parentId = selectedId();
    if (!parentId) return;
    const nodeId = crypto.randomUUID();
    const stepId = crypto.randomUUID();
    const next = addChildEffect(document(), parentId, type, nodeId, stepId);
    if (next === document()) return;
    commit(next);
    setSelectedId(nodeId);
  };

  const duplicate = () => {
    const nodeId = selectedId();
    if (!nodeId || selectedNode()?.kind !== "effect") return;
    const newNodeId = crypto.randomUUID();
    const next = duplicateVariation(
      document(),
      nodeId,
      newNodeId,
      crypto.randomUUID(),
    );
    if (next === document()) return;
    commit(next);
    setSelectedId(newNodeId);
  };

  const updateSelected = (patch: Partial<Pick<Step, "enabled" | "value">>) => {
    const nodeId = selectedId();
    if (!nodeId || selectedNode()?.kind !== "effect") return;
    commit(updateEffect(document(), nodeId, patch), !gestureActive);
  };

  const removeBranch = () => {
    const nodeId = selectedId();
    if (!nodeId) return;
    const result = deleteBranch(document(), nodeId);
    if (result.document === document()) return;
    commit(result.document);
    setSelectedId(result.selectedId);
  };

  const exportSelected = async () => {
    const node = selectedNode();
    const path = node && resolvePath(document(), node.id);
    const asset = path && sourceAssets()[path.sourceId];
    if (!path || !asset) {
      notify("Relink the source image before exporting this branch.");
      return;
    }
    setExporting(true);
    try {
      const blob = await renderer.exportAsset(asset.id, path.steps, "image/png");
      const objectUrl = URL.createObjectURL(blob);
      const anchor = globalThis.document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `${document().name.replace(/[^a-z0-9-]/gi, "-").toLowerCase()}.png`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      notify("Selected branch exported.");
    } catch (error) {
      notify(
        error instanceof RendererError
          ? error.message
          : "Could not export the selected branch.",
      );
    } finally {
      setExporting(false);
    }
  };

  const setName = (name: string) => {
    const next = { ...document(), name };
    setDocument(next);
    persist(next);
  };

  onSettled(() => () => {
    clearTimeout(toastTimer);
    renderer.dispose();
  });

  return {
    document,
    nodes,
    nodeById,
    selectedId,
    setSelectedId,
    selectedNode,
    sourceAssets,
    renderResults,
    toast,
    importing,
    exporting,
    undoStack,
    redoStack,
    setName,
    notify,
    importFiles,
    relinkSource,
    removeSourceAsset,
    addChild,
    duplicate,
    updateSelected,
    removeBranch,
    checkpoint,
    endGesture,
    undo,
    redo,
    exportSelected,
  };
}

export type TreeEditor = ReturnType<typeof createTreeEditor>;
