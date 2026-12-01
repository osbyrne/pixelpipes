# Architecture

## Application layout

Pixelpipes is a single TypeScript + Solid + Vite application at the repository root, organized into clear internal modules under `src/`:

| Directory | Responsibility |
| --- | --- |
| `src/effects/` | Six deterministic pixel operations (`exposure`, `contrast`, `temperature`, `saturation`, `grain`, `vignette`), validation, and histogram bins — zero browser or UI dependencies |
| `src/runtime/` | SHA-256 pixel hashing, 64 MiB LRU `StageCache`, Web Worker protocol, ref-counted Blob URLs, `createRenderer`, and full-resolution export |
| `src/model/` | Pure `RecipeDocument` data structure, validation, v1 migration, tree mutations, and deterministic multi-image forest layout (`layoutForest`) |
| `src/editor/` | Single reactive editor store (`createEditor`) owning document state, 50-step undo/redo history, loaded images, and one renderer session |
| `src/ui/` | Shared greyscale design tokens (`base.css`), `Icon`, `IconButton`, `EffectSlider`, `DialogShell`, `Toast`, and effect metadata |
| `src/components/` | Single-window UI shell (`Header`, `Dialogs`), **Pipes** batch matrix (`PipelineGrid`, `pipeline/*`), and **Tree** forest view (`TreeWorkspace`, `tree/*`) |

## Unified data model (`RecipeDocument`)

`src/model/recipe-tree.ts` defines a single pure, version-2 tree document:

```ts
type RecipeNode = {
  id: string;
  parentId: string; // "root" or another RecipeNode.id
  step: Step;
};

type RecipeDocument = {
  version: 2;
  name: string;
  nodes: RecipeNode[];
};
```

Every imported image in the session runs a copy of this same `RecipeDocument`:

- **Linear recipe** (1 leaf): every image runs the exact same ordered chain of steps.
- **Branched recipe** (2+ leaves): every image runs the exact same tree of variations. Editing a shared ancestor updates every branch across every image; editing a leaf updates only that leaf across every image.
- **Validation & migration**: `validateRecipeDocument` checks IDs, parent references, reserved `"root"` ID, effect value bounds, and acyclicity. `migrateLegacyLinearProject` transparently upgrades v1 `pixelpipes-project-v1` linear recipes into v2 trees.
- **Mutations**:
  - `addChildEffect`: appends a child effect under `"root"` or any effect node (spawning a sibling branch if children already exist).
  - `insertEffectBetween`: inserts a new effect along an existing `parentId -> childId` edge without disturbing siblings.
  - `duplicateVariation`: inserts a sibling with copied settings and no children.
  - `updateEffect`: patches `value` or `enabled`.
  - `moveNode`: swaps an adjacent parent/child pair along unambiguous linear edges.
  - `removeStepSplice` (Pipes): removes one step and re-parents its direct children so downstream steps stay intact.
  - `deleteBranch` (Tree): prunes a node and its entire descendant subtree.

## Single-window views and projection

`src/editor/create-editor.ts` owns one `RecipeDocument`, one `createRenderer()` session, one list of loaded images, and one undo/redo history stack (up to 50 snapshots, with slider gestures coalesced into a single checkpoint).

- **Tree canvas view** (`TreeWorkspace`, `TreeInspector`, `EffectPickerPopover`): uses `layoutForest` (`src/model/tree-layout.ts`) inside a pannable, zoomable spatial viewport (`translate + scale` with cursor-centered zoom and floating zoom/fit controls). Hovering any connector pipe reveals a `+` handle to insert an effect in between two images; hovering any card's right edge reveals a `+` handle to extend or spawn a new branch.
- **Pipes view** (`PipelineGrid`, `PipelineTable`): projects the active root-to-leaf path as rows and loaded images as columns, with hover `+` handles between rows to insert effects in between, a branch button per step, and a branch switcher bar whenever the tree has multiple leaves.

Switching views swaps only the workspace component; imported assets, undo history, and rendered stage URLs remain untouched in memory.

## Effects, rendering, and caching

`src/effects/index.ts` clones source pixels, applies effects in order, clamps to 8-bit RGBA between operations, and preserves alpha.

The editor submits one `RenderTarget` per `(imageId, leafNodeId)` pair to `createRenderer`. Because each target returns every cumulative stage along its root-to-leaf path and `StageCache` keys stages by `(processingVersion, width, height, sourceHash, stepPrefix)`, shared ancestor prefixes are computed once per image and reused across branches and across view switches. New targets are submitted before stale targets are released so shared stage Blob URLs remain reference-counted without flicker.

Previews are capped at 800 pixels on the longest side. Full-resolution exports decode the original asset in a temporary worker and terminate it on completion.
