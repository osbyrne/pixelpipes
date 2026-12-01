import {
  ROOT_NODE_ID,
  type RecipeDocument,
  type RecipeNode,
} from "./recipe-tree";

export const TREE_CARD_WIDTH = 256;
export const TREE_CARD_HEIGHT = 184;
const LEAF_STRIDE = 224;
const ROOT_GAP = 56;
const DEPTH_STRIDE = 312;
const STAGE_PADDING = 24;

export type PositionedTreeCard = {
  key: string;
  imageId: string;
  nodeId: string;
  kind: "source" | "effect";
  x: number;
  y: number;
  depth: number;
  parentNodeId?: string;
};

export type TreeConnector = {
  key: string;
  imageId: string;
  parentNodeId: string;
  nodeId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

export type ForestLayout = {
  cards: PositionedTreeCard[];
  positions: Record<string, PositionedTreeCard>;
  connectors: TreeConnector[];
  width: number;
  height: number;
};

export function cardKey(imageId: string, nodeId: string): string {
  return `${imageId}:${nodeId}`;
}

/**
 * Lays out one full copy of `document`'s effect tree per image, stacked vertically
 * with source roots on the left and effect branches flowing left-to-right.
 */
export function layoutForest(
  document: RecipeDocument,
  imageIds: readonly string[],
): ForestLayout {
  const children = new Map<string, RecipeNode[]>();
  for (const node of document.nodes) {
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }

  const leafCounts = new Map<string, number>();
  const leafCount = (nodeId: string): number => {
    const cached = leafCounts.get(nodeId);
    if (cached !== undefined) return cached;
    const kids = children.get(nodeId) ?? [];
    const count = kids.length
      ? kids.reduce((sum, child) => sum + leafCount(child.id), 0)
      : 1;
    leafCounts.set(nodeId, count);
    return count;
  };

  const cards: PositionedTreeCard[] = [];
  const positions: Record<string, PositionedTreeCard> = {};
  const connectors: TreeConnector[] = [];

  let top = STAGE_PADDING;
  let maxDepth = 0;

  const place = (
    imageId: string,
    nodeId: string,
    kind: "source" | "effect",
    depth: number,
    subtreeTop: number,
    subtreeLeaves: number,
    parentNodeId?: string,
  ) => {
    const span = Math.max(TREE_CARD_HEIGHT, subtreeLeaves * LEAF_STRIDE);
    const key = cardKey(imageId, nodeId);
    const card: PositionedTreeCard = {
      key,
      imageId,
      nodeId,
      kind,
      x: STAGE_PADDING + depth * DEPTH_STRIDE,
      y: subtreeTop + (span - TREE_CARD_HEIGHT) / 2,
      depth,
      parentNodeId,
    };
    cards.push(card);
    positions[key] = card;
    maxDepth = Math.max(maxDepth, depth);

    if (parentNodeId !== undefined) {
      const parent = positions[cardKey(imageId, parentNodeId)];
      if (parent) {
        connectors.push({
          key,
          imageId,
          parentNodeId,
          nodeId,
          x1: parent.x + TREE_CARD_WIDTH,
          y1: parent.y + TREE_CARD_HEIGHT / 2,
          x2: card.x,
          y2: card.y + TREE_CARD_HEIGHT / 2,
        });
      }
    }

    const kids = children.get(nodeId) ?? [];
    let childTop = subtreeTop;
    for (const child of kids) {
      const count = leafCount(child.id);
      place(imageId, child.id, "effect", depth + 1, childTop, count, nodeId);
      childTop += Math.max(TREE_CARD_HEIGHT, count * LEAF_STRIDE);
    }
  };

  const rootLeaves = leafCount(ROOT_NODE_ID);
  const treeSpan = Math.max(TREE_CARD_HEIGHT, rootLeaves * LEAF_STRIDE);

  for (const imageId of imageIds) {
    place(imageId, ROOT_NODE_ID, "source", 0, top, rootLeaves);
    top += treeSpan + ROOT_GAP;
  }

  return {
    cards,
    positions,
    connectors,
    width:
      imageIds.length > 0
        ? STAGE_PADDING * 2 + maxDepth * DEPTH_STRIDE + TREE_CARD_WIDTH
        : 400,
    height: Math.max(400, top),
  };
}
