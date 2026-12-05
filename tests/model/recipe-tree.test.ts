import { describe, expect, test } from "bun:test";
import {
  ROOT_NODE_ID,
  addChildEffect,
  canMoveNode,
  countBranchesThroughNode,
  deleteBranch,
  duplicateVariation,
  emptyRecipeDocument,
  getBranchLabel,
  getLeaves,
  insertEffectBetween,
  migrateLegacyLinearProject,
  moveNode,
  removeStepSplice,
  renderSignature,
  resolveBranchForNode,
  resolvePath,
  updateEffect,
  validateRecipeDocument,
  type RecipeDocument,
} from "../../src/model/recipe-tree";
import {
  PAN_BOUNDARY_MARGIN,
  TREE_CARD_HEIGHT,
  TREE_CARD_WIDTH,
  cardKey,
  clampCanvasPan,
  fitImageCardSize,
  getForestBounds,
  layoutForest,
} from "../../src/model/tree-layout";

const branchedDoc: RecipeDocument = {
  version: 2,
  name: "Branch study",
  nodes: [
    {
      id: "exposure",
      parentId: ROOT_NODE_ID,
      step: {
        id: "step-exposure",
        type: "exposure",
        name: "Exposure",
        enabled: true,
        value: 0.25,
      },
    },
    {
      id: "contrast",
      parentId: "exposure",
      step: {
        id: "step-contrast",
        type: "contrast",
        name: "Contrast",
        enabled: true,
        value: 12,
      },
    },
    {
      id: "temperature",
      parentId: "exposure",
      step: {
        id: "step-temperature",
        type: "temperature",
        name: "Temperature",
        enabled: true,
        value: 18,
      },
    },
    {
      id: "other-branch",
      parentId: ROOT_NODE_ID,
      step: {
        id: "step-other",
        type: "grain",
        name: "Film grain",
        enabled: true,
        value: 10,
      },
    },
  ],
};

const linearDoc: RecipeDocument = {
  version: 2,
  name: "Linear study",
  nodes: [
    {
      id: "step-0",
      parentId: ROOT_NODE_ID,
      step: { id: "step-0", type: "exposure", name: "Exposure", enabled: true, value: 0.25 },
    },
    {
      id: "step-1",
      parentId: "step-0",
      step: { id: "step-1", type: "contrast", name: "Contrast", enabled: true, value: 12 },
    },
    {
      id: "step-2",
      parentId: "step-1",
      step: { id: "step-2", type: "temperature", name: "Temperature", enabled: true, value: 18 },
    },
    {
      id: "step-3",
      parentId: "step-2",
      step: { id: "step-3", type: "grain", name: "Film grain", enabled: true, value: 12 },
    },
  ],
};

describe("RecipeTree model", () => {
  test("emptyRecipeDocument creates a valid empty document", () => {
    const doc = emptyRecipeDocument();
    expect(validateRecipeDocument(doc)).toEqual(doc);
    expect(doc.nodes).toEqual([]);
    expect(getLeaves(doc)).toEqual([]);
    expect(resolvePath(doc, ROOT_NODE_ID)?.steps).toEqual([]);
  });

  test("migrates legacy v1 linear projects to v2 RecipeDocument", () => {
    const legacy = {
      name: "Old project",
      steps: [
        { id: "a", type: "exposure", name: "Exposure", enabled: true, value: 0.5 },
        { id: "b", type: "grain", name: "Film grain", enabled: false, value: 20 },
      ],
    };
    const migrated = migrateLegacyLinearProject(legacy);
    expect(migrated).not.toBeNull();
    expect(migrated!.version).toBe(2);
    expect(migrated!.nodes.map((n) => [n.id, n.parentId])).toEqual([
      ["a", ROOT_NODE_ID],
      ["b", "a"],
    ]);
  });

  test("resolves ordered root-to-node effect paths and leaf branches", () => {
    const path = resolvePath(branchedDoc, "temperature");
    expect(path?.nodeIds).toEqual([ROOT_NODE_ID, "exposure", "temperature"]);
    expect(path?.steps.map((step) => step.type)).toEqual([
      "exposure",
      "temperature",
    ]);
    expect(getLeaves(branchedDoc).map((n) => n.id)).toEqual([
      "contrast",
      "temperature",
      "other-branch",
    ]);
    expect(countBranchesThroughNode(branchedDoc, "exposure")).toBe(2);
    expect(countBranchesThroughNode(branchedDoc, "contrast")).toBe(1);
    expect(resolveBranchForNode(branchedDoc, "exposure")?.id).toBe("contrast");
  });

  test("duplicateVariation creates an adjacent sibling with copied settings and no children", () => {
    const dup = duplicateVariation(
      branchedDoc,
      "temperature",
      "temperature-copy",
      "temperature-copy-step",
    );
    expect(validateRecipeDocument(dup)).not.toBeNull();
    const copy = dup.nodes.find((n) => n.id === "temperature-copy")!;
    expect(copy.parentId).toBe("exposure");
    expect(copy.step).toEqual({
      id: "temperature-copy-step",
      type: "temperature",
      name: "Temperature",
      enabled: true,
      value: 18,
    });
    expect(dup.nodes.some((n) => n.parentId === copy.id)).toBe(false);
    // Disambiguates duplicate leaf names using value.
    const leaves = getLeaves(dup);
    expect(getBranchLabel(dup, "temperature", leaves)).toBe("Temperature (+18)");
  });

  test("addChildEffect and updateEffect preserve document invariants", () => {
    const added = addChildEffect(
      branchedDoc,
      "contrast",
      "vignette",
      "vig-node",
      "vig-step",
    );
    const updated = updateEffect(added, "vig-node", { value: 40, enabled: false });
    expect(validateRecipeDocument(updated)).not.toBeNull();
    const path = resolvePath(updated, "vig-node");
    expect(path?.steps.map((s) => s.type)).toEqual([
      "exposure",
      "contrast",
      "vignette",
    ]);
    expect(path?.steps.at(-1)?.enabled).toBe(false);
    expect(path?.steps.at(-1)?.value).toBe(40);
  });

  test("insertEffectBetween inserts a node along an edge without disturbing siblings", () => {
    const mid = insertEffectBetween(
      branchedDoc,
      "exposure",
      "contrast",
      "vignette",
      "vig-mid",
      "vig-step",
    );
    expect(validateRecipeDocument(mid)).not.toBeNull();
    expect(resolvePath(mid, "contrast")?.nodeIds).toEqual([
      ROOT_NODE_ID,
      "exposure",
      "vig-mid",
      "contrast",
    ]);
    // Sibling branch remains directly under exposure.
    expect(resolvePath(mid, "temperature")?.nodeIds).toEqual([
      ROOT_NODE_ID,
      "exposure",
      "temperature",
    ]);

    // Inserting right after root shifts the subtree under the new node.
    const beforeRootChild = insertEffectBetween(
      mid,
      ROOT_NODE_ID,
      "exposure",
      "saturation",
      "sat-head",
      "sat-step",
    );
    expect(validateRecipeDocument(beforeRootChild)).not.toBeNull();
    expect(resolvePath(beforeRootChild, "contrast")?.nodeIds).toEqual([
      ROOT_NODE_ID,
      "sat-head",
      "exposure",
      "vig-mid",
      "contrast",
    ]);
    expect(resolvePath(beforeRootChild, "other-branch")?.nodeIds).toEqual([
      ROOT_NODE_ID,
      "other-branch",
    ]);
  });

  test("moveNode swaps adjacent nodes along linear segments and blocks ambiguous moves", () => {
    const linear = linearDoc;
    expect(canMoveNode(linear, "step-0", -1)).toBe(false);
    expect(canMoveNode(linear, "step-0", 1)).toBe(true);
    expect(canMoveNode(linear, "step-3", 1)).toBe(false);

    const movedDown = moveNode(linear, "step-0", 1);
    expect(validateRecipeDocument(movedDown)).not.toBeNull();
    expect(resolvePath(movedDown, "step-3")?.nodes.map((n) => n.id)).toEqual([
      "step-1",
      "step-0",
      "step-2",
      "step-3",
    ]);

    const movedBack = moveNode(movedDown, "step-0", -1);
    expect(resolvePath(movedBack, "step-3")?.nodes.map((n) => n.id)).toEqual([
      "step-0",
      "step-1",
      "step-2",
      "step-3",
    ]);

    // Branch point cannot be ambiguously moved down, and its children cannot move up.
    expect(canMoveNode(branchedDoc, "exposure", 1)).toBe(false);
    expect(canMoveNode(branchedDoc, "contrast", -1)).toBe(false);
  });

  test("removeStepSplice removes one step while preserving descendants", () => {
    const linear = linearDoc;
    const spliced = removeStepSplice(linear, "step-0");
    expect(validateRecipeDocument(spliced.document)).not.toBeNull();
    expect(spliced.selectedId).toBe("step-1");
    expect(
      resolvePath(spliced.document, "step-3")?.steps.map((s) => s.type),
    ).toEqual(["contrast", "temperature", "grain"]);
  });

  test("deleteBranch removes descendants while retaining siblings", () => {
    const deleted = deleteBranch(branchedDoc, "exposure");
    expect(deleted.selectedId).toBe(ROOT_NODE_ID);
    expect(deleted.document.nodes.map((n) => n.id)).toEqual(["other-branch"]);
    expect(validateRecipeDocument(deleted.document)).not.toBeNull();
  });

  test("rejects dangling parents, duplicate IDs, reserved root ID, cycles, and out-of-range values", () => {
    const dangling = structuredClone(branchedDoc);
    dangling.nodes[0].parentId = "missing";
    expect(validateRecipeDocument(dangling)).toBeNull();

    const reserved = structuredClone(branchedDoc);
    reserved.nodes[0].id = ROOT_NODE_ID;
    expect(validateRecipeDocument(reserved)).toBeNull();

    const duplicate = structuredClone(branchedDoc);
    duplicate.nodes[3].id = "exposure";
    expect(validateRecipeDocument(duplicate)).toBeNull();

    const cyclic = structuredClone(branchedDoc);
    cyclic.nodes[0].parentId = "temperature";
    expect(validateRecipeDocument(cyclic)).toBeNull();

    for (const value of [-101, 101]) {
      const outOfRange = structuredClone(branchedDoc);
      outOfRange.nodes[1].step = { ...outOfRange.nodes[1].step, value };
      expect(validateRecipeDocument(outOfRange)).toBeNull();
    }
  });

  test("renderSignature depends on ordered processing settings, not node or step IDs", () => {
    const first = resolvePath(branchedDoc, "contrast")!.steps;
    const sibling = resolvePath(branchedDoc, "temperature")!.steps;
    expect(renderSignature("pixel-hash", first)).not.toBe(
      renderSignature("pixel-hash", sibling),
    );
    const renamed = first.map((step) => ({ ...step, id: `other-${step.id}` }));
    expect(renderSignature("pixel-hash", first)).toBe(
      renderSignature("pixel-hash", renamed),
    );
  });

  test("layoutForest duplicates the tree cleanly across multiple images with deterministic geometry", () => {
    const layout = layoutForest(branchedDoc, ["img-a", "img-b"]);
    expect(layoutForest(branchedDoc, ["img-a", "img-b"])).toEqual(layout);
    // 2 images * (1 source + 4 effects) = 10 cards, 2 * 4 = 8 connectors
    expect(layout.cards).toHaveLength(10);
    expect(layout.connectors).toHaveLength(8);

    const aContrast = layout.positions[cardKey("img-a", "contrast")];
    const aTemp = layout.positions[cardKey("img-a", "temperature")];
    const bRoot = layout.positions[cardKey("img-b", ROOT_NODE_ID)];
    const aRoot = layout.positions[cardKey("img-a", ROOT_NODE_ID)];
    expect(Math.abs(aContrast.y - aTemp.y)).toBeGreaterThan(TREE_CARD_HEIGHT);
    expect(bRoot.y).toBeGreaterThan(aRoot.y);
    expect(bRoot.x).toBe(aRoot.x);

    const connector = layout.connectors.find(
      (line) => line.key === cardKey("img-a", "contrast"),
    );
    expect(connector).toMatchObject({
      x1: layout.positions[cardKey("img-a", "exposure")].x + TREE_CARD_WIDTH,
      x2: aContrast.x,
    });
  });

  test("clampCanvasPan disallows panning more than 100px past any card edge", () => {
    const layout = layoutForest(branchedDoc, ["img-a", "img-b"]);
    const bounds = getForestBounds(layout)!;
    const viewport = { width: 800, height: 600 };

    // Attempting to pan far left / top clamps to 100px beyond minX / minY
    const farTopLeft = clampCanvasPan({ x: 5000, y: 5000 }, 1, viewport, bounds);
    expect(-farTopLeft.x).toBe(bounds.minX - PAN_BOUNDARY_MARGIN);
    expect(-farTopLeft.y).toBe(bounds.minY - PAN_BOUNDARY_MARGIN);

    // Attempting to pan far right / bottom clamps to 100px beyond maxX / maxY
    const farBottomRight = clampCanvasPan({ x: -5000, y: -5000 }, 1, viewport, bounds);
    expect(viewport.width - farBottomRight.x).toBe(bounds.maxX + PAN_BOUNDARY_MARGIN);
    expect(viewport.height - farBottomRight.y).toBe(bounds.maxY + PAN_BOUNDARY_MARGIN);
  });

  test("layoutForest sizes each image's cards to match its natural aspect ratio", () => {
    const portrait = fitImageCardSize(1000, 2000);
    expect(portrait.width / portrait.height).toBeCloseTo(0.5, 2);

    const wide = fitImageCardSize(2000, 1000);
    expect(wide.width / wide.height).toBeCloseTo(2, 2);

    const layout = layoutForest(branchedDoc, [
      { id: "portrait", width: 1000, height: 2000 },
      { id: "wide", width: 2000, height: 1000 },
    ]);
    const pCard = layout.positions[cardKey("portrait", ROOT_NODE_ID)];
    const wCard = layout.positions[cardKey("wide", ROOT_NODE_ID)];
    expect(pCard.width).toBe(portrait.width);
    expect(pCard.height).toBe(portrait.height);
    expect(wCard.width).toBe(wide.width);
    expect(wCard.height).toBe(wide.height);

    // Every image aligns to the same vertical column at every step depth, even across mixed aspect ratios.
    for (const nodeId of [ROOT_NODE_ID, "exposure", "contrast", "temperature", "other-branch"]) {
      expect(layout.positions[cardKey("portrait", nodeId)].x).toBe(
        layout.positions[cardKey("wide", nodeId)].x,
      );
    }
  });
});
