import {
  ROOT_NODE_ID,
  type RecipeDocument,
  type RecipeNode,
} from "./recipe-tree";

export const TREE_CARD_WIDTH = 280;
export const TREE_CARD_HEIGHT = 220;
export const PAN_BOUNDARY_MARGIN = 100;
const CONNECTOR_GAP = 64;
const PILL_CLEARANCE = 84;
const ROOT_GAP = 72;
const STAGE_PADDING = 24;
const STAGE_TOP_PADDING = 76;

export type LayoutImageInput =
  | string
  | { id: string; width: number; height: number };

export type PositionedTreeCard = {
  key: string;
  imageId: string;
  nodeId: string;
  kind: "source" | "effect";
  x: number;
  y: number;
  width: number;
  height: number;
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

export function fitImageCardSize(width: number, height: number): {
  width: number;
  height: number;
} {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: TREE_CARD_WIDTH, height: TREE_CARD_HEIGHT };
  }
  const scale = Math.min(TREE_CARD_WIDTH / width, TREE_CARD_HEIGHT / height);
  return {
    width: Math.max(24, Math.round(width * scale)),
    height: Math.max(24, Math.round(height * scale)),
  };
}

/**
 * Lays out one full copy of `document`'s effect tree per image, stacked vertically
 * with source roots on the left and effect branches flowing left-to-right.
 */
export function layoutForest(
  document: RecipeDocument,
  images: readonly LayoutImageInput[],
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

  let top = STAGE_TOP_PADDING;
  let maxRight = 0;

  const rootLeaves = leafCount(ROOT_NODE_ID);
  const resolvedImages = images.map((entry) => ({
    imageId: typeof entry === "string" ? entry : entry.id,
    size:
      typeof entry === "string"
        ? { width: TREE_CARD_WIDTH, height: TREE_CARD_HEIGHT }
        : fitImageCardSize(entry.width, entry.height),
  }));
  const columnWidth = resolvedImages.reduce(
    (max, item) => Math.max(max, item.size.width),
    TREE_CARD_WIDTH > 0 ? 0 : TREE_CARD_WIDTH,
  );
  const depthStride = columnWidth + CONNECTOR_GAP;

  for (const { imageId, size } of resolvedImages) {
    const leafStride = size.height + PILL_CLEARANCE;
    const treeSpan = Math.max(size.height, rootLeaves * leafStride);

    const place = (
      nodeId: string,
      kind: "source" | "effect",
      depth: number,
      subtreeTop: number,
      subtreeLeaves: number,
      parentNodeId?: string,
    ) => {
      const span = Math.max(size.height, subtreeLeaves * leafStride);
      const key = cardKey(imageId, nodeId);
      const card: PositionedTreeCard = {
        key,
        imageId,
        nodeId,
        kind,
        x: STAGE_PADDING + depth * depthStride,
        y: subtreeTop + (span - size.height) / 2,
        width: size.width,
        height: size.height,
        depth,
        parentNodeId,
      };
      cards.push(card);
      positions[key] = card;
      if (card.x + card.width > maxRight) maxRight = card.x + card.width;

      if (parentNodeId !== undefined) {
        const parent = positions[cardKey(imageId, parentNodeId)];
        if (parent) {
          connectors.push({
            key,
            imageId,
            parentNodeId,
            nodeId,
            x1: parent.x + parent.width,
            y1: parent.y + parent.height / 2,
            x2: card.x,
            y2: card.y + card.height / 2,
          });
        }
      }

      const kids = children.get(nodeId) ?? [];
      let childTop = subtreeTop;
      for (const child of kids) {
        const count = leafCount(child.id);
        place(child.id, "effect", depth + 1, childTop, count, nodeId);
        childTop += Math.max(size.height, count * leafStride);
      }
    };

    place(ROOT_NODE_ID, "source", 0, top, rootLeaves);
    top += treeSpan + ROOT_GAP;
  }

  return {
    cards,
    positions,
    connectors,
    width: images.length > 0 ? maxRight + STAGE_PADDING : 400,
    height: Math.max(400, top),
  };
}

export type CanvasBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export function getForestBounds(layout: ForestLayout): CanvasBounds | null {
  if (!layout.cards.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const card of layout.cards) {
    if (card.x < minX) minX = card.x;
    if (card.y < minY) minY = card.y;
    if (card.x + card.width > maxX) maxX = card.x + card.width;
    if (card.y + card.height > maxY) maxY = card.y + card.height;
  }
  return { minX, minY, maxX, maxY };
}

function clampAxis(
  pan: number,
  min: number,
  max: number,
  viewportSpan: number,
  zoom: number,
  margin: number,
  startInset = 0,
): number {
  const lo = viewportSpan - (max + margin) * zoom;
  const hi = startInset - (min - margin) * zoom;
  const low = Math.min(lo, hi);
  const high = Math.max(lo, hi);
  return Math.min(high, Math.max(low, pan));
}

export function clampCanvasPan(
  pan: { x: number; y: number },
  zoom: number,
  viewport: { width: number; height: number },
  bounds: CanvasBounds | null,
  margin = PAN_BOUNDARY_MARGIN,
  leftInset = 0,
): { x: number; y: number } {
  if (!bounds || viewport.width <= 0 || viewport.height <= 0) return pan;
  return {
    x: clampAxis(pan.x, bounds.minX, bounds.maxX, viewport.width, zoom, margin, leftInset),
    y: clampAxis(pan.y, bounds.minY, bounds.maxY, viewport.height, zoom, margin),
  };
}
