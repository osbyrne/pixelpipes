import { describe, expect, test } from "bun:test";
import {
  deleteBranch,
  duplicateVariation,
  resolvePath,
  renderSignature,
  validateTreeDocument,
  type TreeDocument,
} from "../src/tree/model";
import { layoutTree, treeConnectors } from "../src/tree/layout";

const document: TreeDocument = {
  version: 1,
  name: "Branch study",
  sources: [{ id: "source-1", filename: "photo.png" }],
  nodes: [
    { id: "root", kind: "source", sourceId: "source-1" },
    {
      id: "exposure",
      kind: "effect",
      parentId: "root",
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
      kind: "effect",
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
      kind: "effect",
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
      kind: "effect",
      parentId: "root",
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

describe("Pixeltree document", () => {
  test("resolves the ordered root-to-node effect path", () => {
    const path = resolvePath(document, "temperature");
    expect(path?.sourceId).toBe("source-1");
    expect(path?.nodeIds).toEqual(["root", "exposure", "temperature"]);
    expect(path?.steps.map((step) => step.type)).toEqual([
      "exposure",
      "temperature",
    ]);
  });

  test("duplicate variation is a sibling with the same settings and no children", () => {
    const duplicate = duplicateVariation(
      document,
      "temperature",
      "temperature-copy",
      "temperature-copy-step",
    );
    const copy = duplicate.nodes.find((node) => node.id === "temperature-copy");
    expect(copy?.kind).toBe("effect");
    if (!copy || copy.kind !== "effect") throw new Error("missing variation");
    expect(copy.parentId).toBe("exposure");
    expect(copy.step).toEqual({
      id: "temperature-copy-step",
      type: "temperature",
      name: "Temperature",
      enabled: true,
      value: 18,
    });
    expect(duplicate.nodes.some((node) => node.kind === "effect" && node.parentId === copy.id)).toBe(false);
  });

  test("deleting a branch removes descendants while retaining its sibling", () => {
    const deleted = deleteBranch(document, "exposure");
    expect(deleted.selectedId).toBe("root");
    expect(deleted.document.nodes.map((node) => node.id)).toEqual([
      "root",
      "other-branch",
    ]);
    expect(validateTreeDocument(deleted.document)).not.toBeNull();
  });

  test("accepts roots whose image files are missing after reload", () => {
    expect(validateTreeDocument(document)).toEqual(document);
  });

  test("rejects dangling parents, repeated roots, duplicate IDs, and cycles", () => {
    const dangling = structuredClone(document);
    (dangling.nodes[1] as Extract<(typeof dangling.nodes)[number], { kind: "effect" }>).parentId = "no-node";
    expect(validateTreeDocument(dangling)).toBeNull();

    const duplicateRoot = structuredClone(document);
    duplicateRoot.nodes.push({ id: "root-2", kind: "source", sourceId: "source-1" });
    expect(validateTreeDocument(duplicateRoot)).toBeNull();

    const duplicateIds = structuredClone(document);
    duplicateIds.nodes[4].id = "root";
    expect(validateTreeDocument(duplicateIds)).toBeNull();

    const cyclic = structuredClone(document);
    (cyclic.nodes[1] as Extract<(typeof cyclic.nodes)[number], { kind: "effect" }>).parentId = "temperature";
    expect(validateTreeDocument(cyclic)).toBeNull();
  });

  test("rejects effect values outside the effect's range", () => {
    for (const value of [-101, 101]) {
      const outOfRange = structuredClone(document);
      const effect = outOfRange.nodes.find((node) => node.kind === "effect")!;
      if (effect.kind === "effect") effect.step = { ...effect.step, type: "contrast", value };
      expect(validateTreeDocument(outOfRange)).toBeNull();
    }
  });

  test("render signatures depend on ordered processing settings, not UI node IDs", () => {
    const first = resolvePath(document, "contrast")!.steps;
    const sibling = resolvePath(document, "temperature")!.steps;
    expect(renderSignature("pixel-hash", first)).not.toBe(
      renderSignature("pixel-hash", sibling),
    );
    const copy = first.map((step) => ({ ...step, id: `other-${step.id}` }));
    expect(renderSignature("pixel-hash", first)).toBe(
      renderSignature("pixel-hash", copy),
    );
  });

  test("layout gives siblings space and is deterministic", () => {
    const first = layoutTree(document);
    expect(layoutTree(document)).toEqual(first);
    expect(
      Math.abs(first.positions.contrast.y - first.positions.temperature.y),
    ).toBeGreaterThan(184);
    expect(first.positions.exposure.x).toBe(first.positions["other-branch"].x);
  });

  test("connectors join each effect to its direct parent", () => {
    const layout = layoutTree(document);
    const lines = treeConnectors(document, layout);
    expect(lines).toHaveLength(4);
    expect(lines.find((line) => line.id === "contrast")).toMatchObject({
      x1: layout.positions.exposure.x + 256,
      x2: layout.positions.contrast.x,
    });
  });
});
