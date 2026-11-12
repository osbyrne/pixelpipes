import type { EffectNode, TreeDocument, TreeNode } from "./model";

export type PositionedNode = {
  nodeId: string;
  x: number;
  y: number;
  depth: number;
  parentId?: string;
};

export type TreeLayout = {
  positions: Record<string, PositionedNode>;
  width: number;
  height: number;
};

const CARD_WIDTH = 256;
const CARD_HEIGHT = 184;
const LEAF_STRIDE = 246;
const ROOT_GAP = 54;
const DEPTH_STRIDE = 312;

export function layoutTree(document: TreeDocument): TreeLayout {
  const nodeById = new Map(document.nodes.map((node) => [node.id, node]));
  const children = new Map<string, EffectNode[]>();
  for (const node of document.nodes) {
    if (node.kind !== "effect") continue;
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node);
    children.set(node.parentId, siblings);
  }
  const leafCounts = new Map<string, number>();
  const leafCount = (nodeId: string): number => {
    const cached = leafCounts.get(nodeId);
    if (cached) return cached;
    const kids = children.get(nodeId) ?? [];
    const count = kids.length ? kids.reduce((sum, child) => sum + leafCount(child.id), 0) : 1;
    leafCounts.set(nodeId, count);
    return count;
  };
  const positions: Record<string, PositionedNode> = {};
  let top = 20;
  let maxDepth = 0;

  const place = (
    node: TreeNode,
    depth: number,
    subtreeTop: number,
    subtreeLeaves: number,
    parentId?: string,
  ) => {
    const span = Math.max(CARD_HEIGHT, subtreeLeaves * LEAF_STRIDE);
    positions[node.id] = {
      nodeId: node.id,
      x: 20 + depth * DEPTH_STRIDE,
      y: subtreeTop + (span - CARD_HEIGHT) / 2,
      depth,
      parentId,
    };
    maxDepth = Math.max(maxDepth, depth);
    const kids = children.get(node.id) ?? [];
    let childTop = subtreeTop;
    for (const child of kids) {
      const count = leafCount(child.id);
      place(child, depth + 1, childTop, count, node.id);
      childTop += Math.max(CARD_HEIGHT, count * LEAF_STRIDE);
    }
  };

  for (const source of document.nodes.filter(
    (node): node is Extract<TreeNode, { kind: "source" }> =>
      node.kind === "source",
  )) {
    const leaves = leafCount(source.id);
    const span = Math.max(CARD_HEIGHT, leaves * LEAF_STRIDE);
    place(source, 0, top, leaves);
    top += span + ROOT_GAP;
  }
  return {
    positions,
    width: 40 + (maxDepth + 1) * DEPTH_STRIDE + CARD_WIDTH,
    height: Math.max(400, top),
  };
}

export function treeConnectors(document: TreeDocument, layout: TreeLayout) {
  return document.nodes.flatMap((node) => {
    if (node.kind !== "effect") return [];
    const parent = layout.positions[node.parentId];
    const child = layout.positions[node.id];
    if (!parent || !child) return [];
    return [
      {
        id: node.id,
        x1: parent.x + CARD_WIDTH,
        y1: parent.y + CARD_HEIGHT / 2,
        x2: child.x,
        y2: child.y + CARD_HEIGHT / 2,
      },
    ];
  });
}
