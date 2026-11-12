import { definitions, type Operation, type Step } from "@pixel/effects";

export type SourceNode = {
  id: string;
  kind: "source";
  sourceId: string;
};

export type EffectNode = {
  id: string;
  kind: "effect";
  parentId: string;
  step: Step;
};

export type TreeNode = SourceNode | EffectNode;
export type TreeDocument = {
  version: 1;
  name: string;
  sources: { id: string; filename: string }[];
  nodes: TreeNode[];
};

export const emptyTree = (): TreeDocument => ({
  version: 1,
  name: "Untitled tree",
  sources: [],
  nodes: [],
});

const isStep = (value: unknown): value is Step => {
  if (!value || typeof value !== "object") return false;
  const step = value as Partial<Step>;
  return (
    typeof step.id === "string" &&
    step.id.length > 0 &&
    typeof step.type === "string" &&
    Object.hasOwn(definitions, step.type) &&
    typeof step.name === "string" &&
    typeof step.enabled === "boolean" &&
    typeof step.value === "number" &&
    Number.isFinite(step.value)
  );
};

export function validateTreeDocument(value: unknown): TreeDocument | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<TreeDocument>;
  if (
    candidate.version !== 1 ||
    typeof candidate.name !== "string" ||
    !Array.isArray(candidate.sources) ||
    !Array.isArray(candidate.nodes)
  )
    return null;
  if (
    !candidate.sources.every(
      (source) =>
        !!source &&
        typeof source.id === "string" &&
        source.id.length > 0 &&
        typeof source.filename === "string",
    )
  )
    return null;
  const sourceIds = candidate.sources.map((source) => source.id);
  if (new Set(sourceIds).size !== sourceIds.length) return null;
  if (
    !candidate.nodes.every((node) => {
      if (!node || typeof node !== "object" || typeof node.id !== "string")
        return false;
      if (node.kind === "source")
        return typeof node.sourceId === "string";
      return (
        node.kind === "effect" &&
        typeof node.parentId === "string" &&
        isStep(node.step)
      );
    })
  )
    return null;

  const nodes = candidate.nodes as TreeNode[];
  const nodeIds = nodes.map((node) => node.id);
  if (nodeIds.some((id) => !id) || new Set(nodeIds).size !== nodeIds.length)
    return null;
  const stepIds = nodes
    .filter((node): node is EffectNode => node.kind === "effect")
    .map((node) => node.step.id);
  if (new Set(stepIds).size !== stepIds.length) return null;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const sourceSet = new Set(sourceIds);
  const roots = new Map<string, number>();
  for (const node of nodes) {
    if (node.kind === "source") {
      if (!sourceSet.has(node.sourceId)) return null;
      roots.set(node.sourceId, (roots.get(node.sourceId) ?? 0) + 1);
    } else {
      if (node.parentId === node.id || !nodeById.has(node.parentId)) return null;
    }
  }
  if (sourceIds.some((sourceId) => roots.get(sourceId) !== 1)) return null;

  for (const node of nodes) {
    if (node.kind !== "effect") continue;
    const seen = new Set<string>([node.id]);
    let parent = nodeById.get(node.parentId);
    while (parent?.kind === "effect") {
      if (seen.has(parent.id)) return null;
      seen.add(parent.id);
      parent = nodeById.get(parent.parentId);
    }
    if (!parent || parent.kind !== "source") return null;
  }
  return candidate as TreeDocument;
}

export function resolvePath(
  document: TreeDocument,
  nodeId: string,
): { sourceId: string; steps: Step[]; nodeIds: string[] } | null {
  const nodeById = new Map(document.nodes.map((node) => [node.id, node]));
  let node = nodeById.get(nodeId);
  if (!node) return null;
  const reverse: EffectNode[] = [];
  const nodeIds = [node.id];
  while (node.kind === "effect") {
    reverse.push(node);
    node = nodeById.get(node.parentId);
    if (!node) return null;
    nodeIds.push(node.id);
  }
  return {
    sourceId: node.sourceId,
    steps: reverse.reverse().map((effect) => effect.step),
    nodeIds: nodeIds.reverse(),
  };
}

export function renderSignature(sourceFingerprint: string, steps: readonly Step[]) {
  return JSON.stringify([
    sourceFingerprint,
    steps.map((step) => [step.type, step.enabled, step.value]),
  ]);
}

export function addChildEffect(
  document: TreeDocument,
  parentId: string,
  type: Operation,
  nodeId: string,
  stepId: string,
): TreeDocument {
  const parent = document.nodes.find((node) => node.id === parentId);
  if (!parent) return document;
  const definition = definitions[type];
  return {
    ...document,
    nodes: [
      ...document.nodes,
      {
        id: nodeId,
        kind: "effect",
        parentId,
        step: {
          id: stepId,
          type,
          name: definition.name,
          value: definition.initial,
          enabled: true,
        },
      },
    ],
  };
}

export function duplicateVariation(
  document: TreeDocument,
  nodeId: string,
  newNodeId: string,
  newStepId: string,
): TreeDocument {
  const source = document.nodes.find((node) => node.id === nodeId);
  if (!source || source.kind !== "effect") return document;
  return {
    ...document,
    nodes: [
      ...document.nodes,
      {
        id: newNodeId,
        kind: "effect",
        parentId: source.parentId,
        step: { ...source.step, id: newStepId },
      },
    ],
  };
}

export function updateEffect(
  document: TreeDocument,
  nodeId: string,
  patch: Partial<Pick<Step, "enabled" | "value">>,
): TreeDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === nodeId && node.kind === "effect"
        ? { ...node, step: { ...node.step, ...patch } }
        : node,
    ),
  };
}

export function deleteBranch(
  document: TreeDocument,
  nodeId: string,
): { document: TreeDocument; selectedId: string | null } {
  const node = document.nodes.find((candidate) => candidate.id === nodeId);
  if (!node || node.kind !== "effect") return { document, selectedId: nodeId };
  const removed = new Set<string>([nodeId]);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const child of document.nodes) {
      if (child.kind === "effect" && removed.has(child.parentId)) {
        if (!removed.has(child.id)) expanded = true;
        removed.add(child.id);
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

export function removeSource(
  document: TreeDocument,
  sourceId: string,
): TreeDocument {
  const root = document.nodes.find(
    (node): node is SourceNode =>
      node.kind === "source" && node.sourceId === sourceId,
  );
  if (!root) return document;
  let next = document;
  const children = document.nodes.filter(
    (node): node is EffectNode => node.kind === "effect" && node.parentId === root.id,
  );
  for (const child of children) next = deleteBranch(next, child.id).document;
  return {
    ...next,
    sources: next.sources.filter((source) => source.id !== sourceId),
    nodes: next.nodes.filter((node) => node.id !== root.id),
  };
}
