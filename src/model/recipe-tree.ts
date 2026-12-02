import {
  DEFAULT_EXPORT_CONFIG,
  createDefaultExportConfig,
  definitions,
  isValidStep,
  stepExtraKey,
  type Operation,
  type Step,
} from "../effects";

export const ROOT_NODE_ID = "root" as const;

export type RecipeNode = {
  id: string;
  parentId: string;
  step: Step;
};

export type RecipeDocument = {
  version: 2;
  name: string;
  nodes: RecipeNode[];
};

export function emptyRecipeDocument(name = "Untitled project"): RecipeDocument {
  return {
    version: 2,
    name,
    nodes: [],
  };
}

export function validateRecipeDocument(value: unknown): RecipeDocument | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<RecipeDocument>;
  if (
    candidate.version !== 2 ||
    typeof candidate.name !== "string" ||
    !Array.isArray(candidate.nodes)
  ) {
    return null;
  }

  for (const node of candidate.nodes) {
    if (
      !node ||
      typeof node !== "object" ||
      typeof node.id !== "string" ||
      node.id.length === 0 ||
      node.id === ROOT_NODE_ID ||
      typeof node.parentId !== "string" ||
      node.parentId.length === 0 ||
      !isValidStep(node.step)
    ) {
      return null;
    }
  }

  const nodes = candidate.nodes as RecipeNode[];
  const nodeById = new Map<string, RecipeNode>();
  const stepIds = new Set<string>();
  for (const node of nodes) {
    if (nodeById.has(node.id) || stepIds.has(node.step.id)) return null;
    nodeById.set(node.id, node);
    stepIds.add(node.step.id);
  }

  for (const node of nodes) {
    if (node.parentId === node.id) return null;
    if (node.parentId !== ROOT_NODE_ID && !nodeById.has(node.parentId)) {
      return null;
    }
  }

  // Verify every node reaches ROOT_NODE_ID without cycling.
  for (const node of nodes) {
    const seen = new Set<string>([node.id]);
    let parentId = node.parentId;
    while (parentId !== ROOT_NODE_ID) {
      if (seen.has(parentId)) return null;
      seen.add(parentId);
      const parent = nodeById.get(parentId);
      if (!parent) return null;
      parentId = parent.parentId;
    }
  }

  return {
    version: 2,
    name: candidate.name,
    nodes,
  };
}

/** Upgrades a v1 linear Pixelpipes saved project (`{ name, steps }`) into a v2 tree document. */
export function migrateLegacyLinearProject(
  value: unknown,
): RecipeDocument | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as { name?: unknown; steps?: unknown };
  if (
    typeof candidate.name !== "string" ||
    !Array.isArray(candidate.steps) ||
    !candidate.steps.every(isValidStep)
  ) {
    return null;
  }
  const steps = candidate.steps as Step[];
  const ids = steps.map((step) => step.id);
  if (new Set(ids).size !== ids.length || ids.includes(ROOT_NODE_ID)) {
    return null;
  }
  const nodes: RecipeNode[] = steps.map((step, index) => ({
    id: step.id,
    parentId: index === 0 ? ROOT_NODE_ID : steps[index - 1].id,
    step,
  }));
  return validateRecipeDocument({
    version: 2,
    name: candidate.name,
    nodes,
  });
}

export function getChildren(
  document: RecipeDocument,
  parentId: string,
): RecipeNode[] {
  return document.nodes.filter((node) => node.parentId === parentId);
}

export function resolvePath(
  document: RecipeDocument,
  nodeId: string,
): { nodeIds: string[]; nodes: RecipeNode[]; steps: Step[] } | null {
  if (nodeId === ROOT_NODE_ID) {
    return { nodeIds: [ROOT_NODE_ID], nodes: [], steps: [] };
  }
  const nodeById = new Map(document.nodes.map((node) => [node.id, node]));
  let current = nodeById.get(nodeId);
  if (!current) return null;

  const reversed: RecipeNode[] = [];
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current.id)) return null;
    seen.add(current.id);
    reversed.push(current);
    if (current.parentId === ROOT_NODE_ID) break;
    current = nodeById.get(current.parentId);
    if (!current) return null;
  }

  const ordered = reversed.reverse();
  return {
    nodeIds: [ROOT_NODE_ID, ...ordered.map((node) => node.id)],
    nodes: ordered,
    steps: ordered.map((node) => node.step),
  };
}

/** Returns all leaf effect nodes in deterministic depth-first order. */
export function getLeaves(document: RecipeDocument): RecipeNode[] {
  const childrenByParent = new Map<string, RecipeNode[]>();
  for (const node of document.nodes) {
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node);
    childrenByParent.set(node.parentId, list);
  }
  const leaves: RecipeNode[] = [];
  const visit = (parentId: string) => {
    const kids = childrenByParent.get(parentId) ?? [];
    for (const child of kids) {
      const grandkids = childrenByParent.get(child.id) ?? [];
      if (grandkids.length === 0) {
        leaves.push(child);
      } else {
        visit(child.id);
      }
    }
  };
  visit(ROOT_NODE_ID);
  return leaves;
}

/** Finds the first leaf descending from `nodeId` (or `nodeId` itself if it is a leaf). */
export function resolveBranchForNode(
  document: RecipeDocument,
  nodeId: string,
): RecipeNode | null {
  const childrenByParent = new Map<string, RecipeNode[]>();
  for (const node of document.nodes) {
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node);
    childrenByParent.set(node.parentId, list);
  }

  if (nodeId !== ROOT_NODE_ID) {
    const exists = document.nodes.some((node) => node.id === nodeId);
    if (!exists) return getLeaves(document)[0] ?? null;
  }

  let currentId = nodeId;
  const seen = new Set<string>();
  while (true) {
    if (seen.has(currentId)) return null;
    seen.add(currentId);
    const kids = childrenByParent.get(currentId) ?? [];
    if (kids.length === 0) {
      if (currentId === ROOT_NODE_ID) return null;
      return document.nodes.find((node) => node.id === currentId) ?? null;
    }
    currentId = kids[0].id;
  }
}

export function countBranchesThroughNode(
  document: RecipeDocument,
  nodeId: string,
): number {
  const childrenByParent = new Map<string, RecipeNode[]>();
  for (const node of document.nodes) {
    const list = childrenByParent.get(node.parentId) ?? [];
    list.push(node);
    childrenByParent.set(node.parentId, list);
  }
  const count = (id: string): number => {
    const kids = childrenByParent.get(id) ?? [];
    if (kids.length === 0) return id === ROOT_NODE_ID ? 0 : 1;
    return kids.reduce((sum, child) => sum + count(child.id), 0);
  };
  return count(nodeId);
}

export function formatStepValue(step: Step): string {
  if (!step.enabled) return "Bypassed";
  if (step.type === "color_to_alpha") {
    return `${(step.color ?? "#ffffff").toUpperCase()} · ${step.value}% / ${step.alphaThreshold ?? 100}%`;
  }
  if (step.type === "brightness_contrast") {
    const b = step.brightness ?? 0;
    const bp = b > 0 ? `+${b}` : `${b}`;
    const cp = step.value > 0 ? `+${step.value}` : `${step.value}`;
    return `B ${bp} · C ${cp}`;
  }
  if (step.type === "threshold") {
    const ch = step.channel ?? "luma";
    const hi = step.thresholdHigh ?? 255;
    if (ch === "luma" && hi === 255) return `${step.value}`;
    return `${ch} · ${step.value}–${hi}`;
  }
  if (step.type === "scale_image") {
    const unit = step.resolutionUnit === "ppmm" ? "px/mm" : "ppi";
    const res = step.resolution ?? 250;
    const size =
      step.lockAspect === false && step.targetHeight
        ? `${step.value}×${step.targetHeight} px`
        : `${step.value} px`;
    return `${size} · ${res} ${unit}`;
  }
  if (step.type === "crop_to_content") {
    const mode = step.cropMode ?? "auto";
    return step.value > 0 ? `${mode} · +${step.value} px` : mode;
  }
  if (step.type === "export") {
    const cfg = step.exportConfig ?? DEFAULT_EXPORT_CONFIG;
    const fmt =
      cfg.format === "image/jpeg"
        ? "JPEG"
        : cfg.format === "image/webp"
          ? "WebP"
          : "PNG";
    const detail =
      cfg.format === "image/png"
        ? `L${cfg.compressionLevel}`
        : `${cfg.quality}%`;
    return `${fmt} · ${detail}`;
  }
  const def = definitions[step.type];
  const prefix = def.min < 0 && step.value > 0 ? "+" : "";
  return `${prefix}${step.value}${def.unit ? ` ${def.unit}` : ""}`;
}

export function getBranchLabel(
  document: RecipeDocument,
  leafId: string,
  allLeaves = getLeaves(document),
): string {
  const leaf = document.nodes.find((node) => node.id === leafId);
  if (!leaf) return "Branch";
  const sameName = allLeaves.filter(
    (candidate) => candidate.step.name === leaf.step.name,
  );
  if (sameName.length <= 1) return leaf.step.name;
  return `${leaf.step.name} (${formatStepValue(leaf.step)})`;
}

export function renderSignature(
  sourceFingerprint: string,
  steps: readonly Step[],
): string {
  return JSON.stringify([
    sourceFingerprint,
    steps.map((step) => [
      step.type,
      step.enabled,
      step.enabled ? step.value : 0,
      ...(step.enabled ? stepExtraKey(step) : []),
    ]),
  ]);
}

export function createStep(type: Operation, stepId: string): Step {
  const def = definitions[type];
  switch (type) {
    case "color_to_alpha":
      return {
        id: stepId,
        type,
        name: def.name,
        value: def.initial,
        enabled: true,
        color: "#ffffff",
        alphaThreshold: 100,
        blendMode: "replace",
        opacity: 100,
      };
    case "brightness_contrast":
      return {
        id: stepId,
        type,
        name: def.name,
        value: def.initial,
        enabled: true,
        brightness: 0,
      };
    case "threshold":
      return {
        id: stepId,
        type,
        name: def.name,
        value: def.initial,
        enabled: true,
        thresholdHigh: 255,
        channel: "luma",
      };
    case "scale_image":
      return {
        id: stepId,
        type,
        name: def.name,
        value: def.initial,
        enabled: true,
        lockAspect: true,
        interpolation: "cubic",
        resolution: 250,
        lockResolution: true,
        resolutionUnit: "ppi",
      };
    case "crop_to_content":
      return {
        id: stepId,
        type,
        name: def.name,
        value: def.initial,
        enabled: true,
        cropMode: "auto",
      };
    case "export":
      return {
        id: stepId,
        type,
        name: def.name,
        value: def.initial,
        enabled: true,
        exportConfig: createDefaultExportConfig(),
      };
    default:
      return { id: stepId, type, name: def.name, value: def.initial, enabled: true };
  }
}

export function addChildEffect(
  document: RecipeDocument,
  parentId: string,
  type: Operation,
  nodeId: string,
  stepId: string,
): RecipeDocument {
  if (
    parentId !== ROOT_NODE_ID &&
    !document.nodes.some((node) => node.id === parentId)
  ) {
    return document;
  }
  return {
    ...document,
    nodes: [
      ...document.nodes,
      {
        id: nodeId,
        parentId,
        step: createStep(type, stepId),
      },
    ],
  };
}

/**
 * Inserts a new effect node along an existing edge `parentId -> childId`,
 * producing `parentId -> newNode -> childId` while leaving siblings untouched.
 */
export function insertEffectBetween(
  document: RecipeDocument,
  parentId: string,
  childId: string,
  type: Operation,
  nodeId: string,
  stepId: string,
): RecipeDocument {
  const childIndex = document.nodes.findIndex(
    (node) => node.id === childId && node.parentId === parentId,
  );
  if (childIndex < 0) return document;
  const inserted: RecipeNode = {
    id: nodeId,
    parentId,
    step: createStep(type, stepId),
  };
  const nextNodes = document.nodes.map((node) =>
    node.id === childId ? { ...node, parentId: nodeId } : node,
  );
  nextNodes.splice(childIndex, 0, inserted);
  return {
    ...document,
    nodes: nextNodes,
  };
}

export function duplicateVariation(
  document: RecipeDocument,
  nodeId: string,
  newNodeId: string,
  newStepId: string,
): RecipeDocument {
  const index = document.nodes.findIndex((node) => node.id === nodeId);
  if (index < 0) return document;
  const source = document.nodes[index];
  const copy: RecipeNode = {
    id: newNodeId,
    parentId: source.parentId,
    step: { ...structuredClone(source.step), id: newStepId },
  };
  const nextNodes = [...document.nodes];
  nextNodes.splice(index + 1, 0, copy);
  return {
    ...document,
    nodes: nextNodes,
  };
}

export function getExportNodes(document: RecipeDocument): RecipeNode[] {
  return document.nodes.filter(
    (node) => node.step.type === "export" && node.step.enabled,
  );
}

/** Finds the active export step config along `nodeId`'s path (checking `nodeId` and its ancestors). */
export function resolveExportStepForNode(
  document: RecipeDocument,
  nodeId: string,
): RecipeNode | null {
  const path = resolvePath(document, nodeId);
  if (!path) return null;
  for (let i = path.nodes.length - 1; i >= 0; i--) {
    if (path.nodes[i].step.type === "export" && path.nodes[i].step.enabled) {
      return path.nodes[i];
    }
  }
  return null;
}

export type StepPatch = Partial<Omit<Step, "id" | "type" | "name">>;

export function updateEffect(
  document: RecipeDocument,
  nodeId: string,
  patch: StepPatch,
): RecipeDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === nodeId ? { ...node, step: { ...node.step, ...patch } } : node,
    ),
  };
}

export function canMoveNode(
  document: RecipeDocument,
  nodeId: string,
  direction: -1 | 1,
): boolean {
  const node = document.nodes.find((candidate) => candidate.id === nodeId);
  if (!node) return false;
  if (direction === -1) {
    if (node.parentId === ROOT_NODE_ID) return false;
    return getChildren(document, node.parentId).length === 1;
  }
  return getChildren(document, node.id).length === 1;
}

/**
 * Swaps an adjacent parent/child pair along an unambiguous linear segment:
 * `grandparent -> A -> B -> children(B)` becomes `grandparent -> B -> A -> children(B)`.
 */
export function moveNode(
  document: RecipeDocument,
  nodeId: string,
  direction: -1 | 1,
): RecipeDocument {
  if (!canMoveNode(document, nodeId, direction)) return document;
  const node = document.nodes.find((candidate) => candidate.id === nodeId)!;
  const upper =
    direction === -1
      ? document.nodes.find((candidate) => candidate.id === node.parentId)!
      : node;
  const lower =
    direction === -1 ? node : getChildren(document, node.id)[0]!;

  const grandparentId = upper.parentId;
  const swapped = document.nodes.map((candidate) => {
    if (candidate.id === lower.id) {
      return { ...candidate, parentId: grandparentId };
    }
    if (candidate.id === upper.id) {
      return { ...candidate, parentId: lower.id };
    }
    if (candidate.parentId === lower.id) {
      return { ...candidate, parentId: upper.id };
    }
    return candidate;
  });

  // Also swap array positions of upper and lower so serialization order matches visual flow.
  const upperIdx = swapped.findIndex((c) => c.id === upper.id);
  const lowerIdx = swapped.findIndex((c) => c.id === lower.id);
  if (upperIdx >= 0 && lowerIdx >= 0) {
    [swapped[upperIdx], swapped[lowerIdx]] = [
      swapped[lowerIdx],
      swapped[upperIdx],
    ];
  }

  return {
    ...document,
    nodes: swapped,
  };
}

/** Removes a single step and splices its direct children onto its parent. */
export function removeStepSplice(
  document: RecipeDocument,
  nodeId: string,
): { document: RecipeDocument; selectedId: string } {
  const node = document.nodes.find((candidate) => candidate.id === nodeId);
  if (!node) return { document, selectedId: ROOT_NODE_ID };
  const children = getChildren(document, nodeId);
  const nextNodes = document.nodes
    .filter((candidate) => candidate.id !== nodeId)
    .map((candidate) =>
      candidate.parentId === nodeId
        ? { ...candidate, parentId: node.parentId }
        : candidate,
    );
  const selectedId =
    children[0]?.id ??
    (node.parentId !== ROOT_NODE_ID ? node.parentId : nextNodes[0]?.id ?? ROOT_NODE_ID);
  return {
    document: { ...document, nodes: nextNodes },
    selectedId,
  };
}

/** Deletes a node and its entire descendant subtree. */
export function deleteBranch(
  document: RecipeDocument,
  nodeId: string,
): { document: RecipeDocument; selectedId: string } {
  const node = document.nodes.find((candidate) => candidate.id === nodeId);
  if (!node) return { document, selectedId: ROOT_NODE_ID };
  const removed = new Set<string>([nodeId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const child of document.nodes) {
      if (removed.has(child.parentId) && !removed.has(child.id)) {
        removed.add(child.id);
        expanded = true;
      }
    }
  }
  return {
    document: {
      ...document,
      nodes: document.nodes.filter((candidate) => !removed.has(candidate.id)),
    },
    selectedId: node.parentId,
  };
}
