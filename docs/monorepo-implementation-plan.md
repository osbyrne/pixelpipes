# Three-app monorepo implementation plan

Execution brief for GPT 6.1 Luna. Implement this plan in the existing repository; this document itself does not authorize a production deployment.

## 1. Outcome and scope

Convert the current editor into a Bun workspace containing three independently buildable and deployable frontends:

- **Pixelmod**: the existing classical editor, with image tabs, selected-image canvas, effects list, and inspector.
- **Pixelpipes**: the existing semantic HTML table, with effects as rows, images as columns, and cumulative previews in cells.
- **Pixeltree**: a working branching editor showing source images, intermediate edits, and alternative branches together.

Each app has its own package.json, HTML entrypoint, Vite configuration, Wrangler configuration, public assets, and app state. There is no in-app view selector and no combined application that chooses a frontend at runtime.

Share effects, browser processing infrastructure, selected UI primitives, and the linear editing model used by the first two apps. Bundle shared source into each app at build time. Do not introduce a separately hosted library, network processing service, account system, SSR, or a cross-app session service.

Deliver the actual implementation, tests, deployment configuration, and documentation. A tree placeholder does not satisfy the plan.

## 2. Required technology and version policy

- Bun for package management, workspace commands, development scripts, and unit tests. One root bun.lock.
- Solid **2.0**, including a compatible release candidate if 2.0 stable is unavailable. Use the separate `@solidjs/web` renderer and compatible `@solidjs/vite-plugin`. Do not install Solid 1 or use its APIs as a fallback.
- StyleX through `@stylexjs/stylex` and `@stylexjs/unplugin`. Preserve working existing CSS during extraction; put new components and shared tokens in StyleX. Keep ordinary CSS for resets and selectors where appropriate.
- Resolve **vite@latest** and **typescript@latest** when implementing. Commit their resolved versions in the lockfile; use the same versions everywhere.
- Effect **v4**. Inspect package metadata: choose a published 4.x release, or the official v4 prerelease channel if necessary. Do not assume `effect@latest` means v4 and do not downgrade to v3.
- TanStack is optional. Initially preserve the existing HTML table and use no router: each app has one workspace. Add a TanStack adapter only for a concrete requirement after checking its peer dependencies and proving Solid 2 compatibility. Do not downgrade Solid to accommodate an adapter.
- Do not add Nx, Turborepo, Changesets, or package publishing infrastructure for this three-app repository.

Use root Bun catalogs, or an equivalent single root version policy, for matching library versions. Solid packages used by shared UI/state packages must be peer dependencies plus matching development dependencies. Configure Vite to deduplicate `solid-js` and `@solidjs/web` where needed. Do not allow two Solid runtimes in one app.

## 3. Target layout and dependency rules

```text
apps/
  pixelmod/
    package.json, index.html, tsconfig.json, vite.config.ts, wrangler.jsonc
    public/
    src/{main.tsx,App.tsx,components/,editor/,app.css}
  pixelpipes/
    package.json, index.html, tsconfig.json, vite.config.ts, wrangler.jsonc
    public/
    src/{main.tsx,App.tsx,components/,editor/,app.css}
  pixeltree/
    package.json, index.html, tsconfig.json, vite.config.ts, wrangler.jsonc
    public/
    src/{main.tsx,App.tsx,components/,editor/,app.css}
packages/
  effects/
    package.json, tsconfig.json, src/, tests/
  image-runtime/
    package.json, tsconfig.json, src/, tests/
  linear-editor/
    package.json, tsconfig.json, src/, tests/
  ui/
    package.json, tsconfig.json, src/
tooling/
  vite.ts
scripts/
  dev.ts
tests/
  browser/
  fixtures/
docs/
  architecture.md
package.json
bun.lock
tsconfig.base.json
playwright.config.ts
```

Package names: `@pixel/effects`, `@pixel/image-runtime`, `@pixel/linear-editor`, `@pixel/ui`; app package names: `@pixel/pixelmod`, `@pixel/pixelpipes`, `@pixel/pixeltree`. All packages are private ESM workspaces with explicit exports. Use `workspace:*` dependencies, never cross-package relative source imports.

Allowed dependency direction:

- effects: no Solid, DOM, browser Worker, or UI dependencies.
- image-runtime → effects; browser APIs and Effect v4 are allowed, Solid is not.
- linear-editor → effects + image-runtime; Solid state and Effect v4 are allowed, UI components are not.
- ui → effects types/parameter metadata only where necessary; Solid and StyleX are allowed. No dependency on any editor store or runtime.
- pixelmod/pixelpipes → the four packages.
- pixeltree → effects + image-runtime + ui; its tree document/state remains app-local.

Use source exports for internal TypeScript/TSX packages so Vite compiles them; no separate library bundling stage is required. Verify both Solid JSX and StyleX transformations include imported workspace sources. Make config factories create fresh plugin instances per app. Resolve app roots/assets from the app configuration, not the caller's working directory. Do not import browser worker modules through a general-purpose barrel.

## 4. Execution order

### Phase A — Baseline and tooling

1. Read repository instructions and inspect git status. This working tree already contains modified and untracked implementation files; preserve them and use the working tree as the migration source. Do not reset to HEAD or discard existing work.
2. Run the current build, unit tests, and available browser tests. Record existing failures separately from regressions. Inspect installed Solid 2 and Effect 4 APIs before changing them.
3. Resolve the required dependency versions and record the exact resolved versions in architecture.md. Verify the Vite/Solid plugin/StyleX combination with a production build before large file moves. If required latest tooling is incompatible, document the exact error and blocker; do not silently substitute older Vite/TypeScript or Solid 1.
4. Create root workspaces `apps/*` and `packages/*`; keep the root private. Add shared strict TypeScript options and per-workspace configs. Include tests and configuration files in typechecking, with appropriate browser/worker environments.
5. Establish root and app scripts described in Phase E and section 5. Keep dependency declarations local to the packages that actually import them.

Acceptance: dependency installation succeeds, the version policy is explicit, and a real app can build with shared TSX and StyleX source.

### Phase B — Extract the processing engine

Move and refactor the existing code as follows:

| Existing source | Destination/responsibility |
| --- | --- |
| src/pipeline.ts | effects: operation identifiers, processing types, numeric defaults/ranges, processPixels, histogram computation |
| src/editor/hash.ts | image-runtime: pixel hashing |
| src/editor/stage-cache.ts | image-runtime: bounded stage cache and render keys |
| src/processor.worker.ts | image-runtime: worker entrypoint and typed request/response protocol |
| src/editor/image.ts | Split: browser assets/rendering in image-runtime; reactive linear view adapter in linear-editor |
| src/editor/export.ts | image-runtime: full-resolution export |
| src/editor/project.ts | linear-editor: linear document commands, persistence, undo/redo |
| src/editor/backend.ts | linear-editor: linear backend composition and describeBackend |

Keep all six existing effects and their pixel output unchanged. Preserve deterministic grain, source immutability, 8-bit clamping between operations, and alpha behavior. Retain compatible Step fields during migration; do not rewrite every operation to support hypothetical future effects.

Separate cosmetic metadata (icon choice, descriptive copy) from processing definitions. Put default project steps in linear-editor, not effects. Move histogram SVG path formatting into UI; bin computation can remain pure processing code.

The browser runtime must support arbitrary independent render targets, rather than only one global steps accessor. Define and export concrete types for:

```ts
type RenderTarget = {
  targetId: string;
  assetId: string;
  steps: readonly Step[];
};

type RenderRequest = {
  requestId: number;
  revision: number;
  targets: readonly RenderTarget[];
};
```

Implement an asset store and renderer session with these responsibilities:

- Asset store: ordered file import, image decoding, original dimensions, preview pixels with maximum dimension 800, source fingerprints, original file/blob handles, source removal, disposal.
- Renderer session: submit target requests; return per-target stage results, status, and errors tagged with request/revision and target IDs; ignore superseded results; release target results; dispose workers and owned preview URLs.
- Export: process the original asset at full resolution with the supplied ordered steps; return a PNG/JPEG Blob; always terminate temporary workers on success or failure.

Use a `createRenderer` factory and expose its typed interface. Prefer one preview worker per app/session, not one per tree node. Preserve the simple serialized worker queue initially. Support releasing targets removed from a tree; results for removed assets/targets must not reappear after asynchronous completion.

Keep processing content-addressed. Cache keys include a processing-version constant, preview width/height, source pixel fingerprint, and ordered processing parameters. They exclude UI node IDs, labels, and selection. Identical prefixes across branches/images can reuse stages. Preserve the 64 MiB worker pixel-cache bound. Do not revoke a shared preview URL while another live target still uses it. Releasing the final reference and session disposal must release resources.

Represent asynchronous import, persistence, and export errors with Effect v4 and typed failure values at service boundaries. Keep pixel loops synchronous and pure. Do not add Effect wrappers around every arithmetic operation or require a large dependency-injection framework.

Acceptance: existing pixel/cache tests pass from their new packages, two targets with different paths render independently, shared prefixes reuse cache entries, stale responses cannot overwrite newer results, and exported images retain original dimensions.

### Phase C — Extract shared controls and split the existing apps

1. Extract Icon, IconButton, theme tokens, effect parameter input, toast presentation, and reusable dialog presentation into ui where they have real consumers. Shared components take explicit values/callbacks; they never call an app's useEditor hook.
2. Keep app-specific Header composition, dialog workflows, shortcuts, canvas viewport, and selection in each app. A little app-shell duplication is acceptable; do not create a shared component with a large `mode` switch.
3. Split src/styles.ts and src/style.css into shared tokens/reset and app-owned layout styles. Preserve the current working appearance; avoid carrying tree/canvas/table layout rules into every app unnecessarily.
4. Pixelmod mounts ClassicalEditor unconditionally. Move its Canvas, Inspector, Sidebar, ToolRail, and related code into that app where used. Retain its current batch-import/image-tabs behavior and shared effect chain.
5. Pixelpipes mounts PipelineGrid/PipelineTable unconditionally. Move all pipeline components into that app. Preserve the semantic table, sticky effect column, cumulative stages, empty states, horizontal scrolling, and exact image/effect targeting.
6. Remove view/setView, conditional view rendering, the view-selector control and CSS, and tests that switch views. Do not replace them with another frontend selector.
7. Split create-editor.ts into app controllers and the linear backend API. Share editing/history/rendering behavior; keep canvas pan/zoom out of linear-editor. Give linear-editor an explicit storage key and optional injected storage adapter.
8. Configure namespaces `pixelmod-project-v1`, `pixelpipes-project-v1`, `pixeltree-project-v1`. On Pixelpipes, migrate a valid legacy `pixelpipes-project` value only when the new key is absent. Leave the old key intact. Validate saved data and fall back safely on malformed or incompatible values.
9. Make demo-image loading explicit app configuration rather than runtime code hardcoded to `/dunes.jpg`. Give each app the public assets it needs. A small copied demo image is acceptable; do not create another package solely for it. Keep source attribution.

Persistence remains recipes/settings only; source files, preview pixels, Blob URLs, undo history, and render status are session-only. Reloading may require reimporting user images, as it does today. The UI must not imply that those image files were saved.

Acceptance: both existing workflows operate independently, with no selector or imports from sibling apps. Editing an identical recipe produces the same output in both apps. Pixelpipes preserves the table geometry regression checks.

### Phase D — Implement Pixeltree as a useful first version

Use an app-local forest: one source root per imported image. Each effect node has exactly one parent. No merge nodes or cycles; do not build a general DAG editor.

```ts
type SourceNode = {
  id: string;
  kind: "source";
  sourceId: string;
};

type EffectNode = {
  id: string;
  kind: "effect";
  parentId: string;
  step: Step;
};

type TreeDocument = {
  version: 1;
  name: string;
  sources: { id: string; filename: string }[];
  nodes: (SourceNode | EffectNode)[];
};
```

Source IDs are document references, mapped separately to session asset IDs; do not persist live URLs or worker handles. Validate unique IDs, existing parents/source references, one root per source, and absence of cycles when restoring. Retain missing-source roots after reload and provide a per-root “Relink image” action; relinking is explicit and triggers fresh previews rather than assuming filename identity.

Define these commands and their semantics before wiring UI:

- Import images: create source records/roots in import order.
- Add child effect: append a new effect node under the selected source/effect node. Repeating this on the same parent creates sibling alternatives.
- Duplicate variation: copy the selected effect node as a sibling with the same parent and settings, a new ID, and no children. Disable this command for source nodes. The copy becomes selected.
- Update/toggle effect: mutate that node; recompute it and descendants, preserving other branches.
- Delete branch: remove the selected effect node and all descendants; select its parent. Source removal is a separate action that removes its whole tree and asset reference.
- Undo/redo: restore document edits, including branch add/delete/update. Coalesce slider gestures into one history entry. Selection and pan/zoom are presentation state, not history. Keep a bounded history. File import/removal/relink clears document history so undo cannot resurrect a released source handle; explain this limitation in architecture.md.
- Export selected: resolve the source and root-to-selection effect path; export full resolution through image-runtime. Selecting a source exports the original. Disable export while its source is missing.

Build a pure `resolvePath(document, nodeId)` function. Render each live effect node using its root asset and resolved steps. Nodes use content-based cached prefixes even though document IDs differ. Selection alone must not render again. A changed ancestor changes descendants; a changed sibling does not invalidate other branches.

UI: header with project/import/undo/redo/export actions, scrollable tree workspace with all roots and node thumbnails, and selected-node inspector. Show effect name/value, bypass state, and pending/error status. Provide Add child effect, Duplicate variation, and Delete branch actions. Handle no images, missing source, no selected node, and rendering failures.

Use a deterministic layered layout with fixed-size node cards and SVG connectors under HTML cards. Roots run vertically; depth runs horizontally; use subtree leaf counts to allocate vertical space without overlapping siblings. Use scrolling for the first version. No drag rewiring, graph library, arbitrary node positioning, minimap, virtualization, or zoom system is required. Node selection must be keyboard accessible, and all actions must have meaningful accessible names.

Acceptance scenario: import one image; add Exposure; add Contrast and Temperature as two children of Exposure; show all four thumbnails simultaneously; change Temperature and observe Contrast unchanged; change Exposure and observe both children update; duplicate Temperature as a sibling and adjust the copy; delete and undo a branch; export the selected branch at original resolution.

### Phase E — Deployment configuration and developer commands

Each app's wrangler.jsonc names its own Worker (`pixelmod`, `pixelpipes`, `pixeltree`), enables workers.dev deployment, supplies a valid compatibility date, and serves its own `./dist` static assets with SPA fallback. No server Worker entrypoint is needed for a static-only deployment. The browser processing Worker is a Vite-generated asset, not the Cloudflare Worker.

Intended URLs, assuming the existing account subdomain is osbyrne:

```text
https://pixelmod.osbyrne.workers.dev
https://pixelpipes.osbyrne.workers.dev
https://pixeltree.osbyrne.workers.dev
```

Provide app-local scripts `dev`, `typecheck`, `build`, `preview`, `deploy:dry-run`, and `deploy`. Build runs typecheck then Vite. Deploy builds that app then invokes Wrangler with that app's config. Dry-run builds and invokes Wrangler's deployment dry run; it must not publish.

## 5. Root command contract

Implement and document these commands; use scripts when package-manager filter syntax alone is insufficient:

```sh
bun install
bun run dev                         # Pixelpipes, port 5173
bun run dev:pixelpipes              # port 5173
bun run dev:pixelmod                # port 5174
bun run dev:pixeltree               # port 5175
bun run dev:all                     # all three, clean signal handling
bun run dev:pixelpipes --remote     # preserve the existing tunnel workflow
bun run typecheck                   # every app, package, and test/config project
bun run build                       # every app; dependency failures stop the build
bun run test                        # pure/state tests; browser condition for Solid
bun run test:browser                # launches/manages its own app servers
bun run deploy:pixelmod:dry-run
bun run deploy:pixelpipes:dry-run
bun run deploy:pixeltree:dry-run
bun run deploy:pixelmod
bun run deploy:pixelpipes
bun run deploy:pixeltree
```

Root deploy commands target exactly one app; do not create an implicit deploy-all default. Root tooling should exit nonzero on failure. Preserve argument forwarding and child-process cleanup in scripts/dev.ts; pass an explicit app root and port and remove its fixed-5173 assumption for tunnel mode. Use strict ports to avoid accidentally tunneling another app.

Update README with quick start, app names/URLs/ports, commands, persistence limitations, and deployment instructions. architecture.md records package APIs, dependency directions, source-vs-session state, version choices, tree semantics, and cache ownership. Do not implement cross-app project import/export in this migration; define it as follow-up work rather than implying compatibility already exists.

## 6. Verification requirements

Preserve and relocate the existing pipeline, project, backend, and stage-cache tests. Add focused tests for the new boundaries and branch behavior; avoid duplicating tests for unchanged presentational components.

- effects: existing pixel invariants and deterministic ordered processing remain unchanged.
- image-runtime: distinct render paths, shared-prefix caching, dimension/version-sensitive keys, stale responses, per-target errors, shared-resource lifetime, disposal.
- linear-editor: effect commands/history/persistence and valid legacy migration; malformed storage is handled safely.
- pixeltree: path resolution, branching and duplicate semantics, delete subtree/undo, missing-source relink state, ancestry invalidation, cycle/dangling-parent validation.

Convert scripts/smoke.ts and scripts/pipeline-layout.ts into Playwright suites under tests/browser. Configure three projects/base URLs and webServer entries. Unit tests must not silently pass because Solid resolves to its server runtime; preserve the existing browser resolution condition where required.

Browser coverage:

1. Pixelpipes: preserve current functional and exact table geometry cases, including zero images/effects, removing the middle/first/final column, narrow horizontal scrolling, imports/drop, alpha, cache reuse, history, and export.
2. Pixelmod: selected-image tabs/canvas, parameter editing, bypass, add/reorder/remove, history, original comparison, import/remove, export, and usable narrow layout.
3. Pixeltree: execute the full Phase D acceptance scenario, including independent sibling results and descendant updates.
4. Every app: no view selector, no page errors, working shared StyleX controls in a production build, and worker asset loading from that app's build. Decode at least one downloaded export and assert original dimensions; check alpha for PNG. Verify effect output by pixels/hash rather than only a changed Blob URL.

Run browser checks against production builds as part of final verification so workspace compilation and worker URLs are exercised. A successful dev server alone is insufficient. Automated browser tests may run headless; no manual browser preview is required by this plan.

Perform frozen-lockfile installation, typecheck, unit tests, all three production builds, browser suites, and each deployment dry run. Record actual commands/outcomes. If cloud credentials or tooling block a dry run, report the precise blocker; do not claim deployment readiness was verified. Do not publish anything to resolve a verification issue.

## 7. Completion and execution discipline

Work in phases and validate the relevant boundary before continuing. Keep one canonical effects implementation and one canonical renderer; do not fork the existing src tree wholesale into three copies. Remove obsolete root application files after their replacements work, and update imports/test fixtures/scripts consistently.

Do the implementation directly unless the user separately requests delegation. Make routine decisions using this brief rather than pausing for repeated approvals. Preserve unrelated working-tree changes. Do not add new features outside this scope to solve hypothetical future requirements.

The task is complete when all three apps are usable, the stated commands work, packages obey the dependency rules, meaningful checks pass or external blockers are clearly identified, and documentation describes the resulting repository accurately. Finish with a concise report of changes, verification results, remaining limitations, and exact deployment commands. Production deployment remains a separate user action.

## References

- Bun workspaces: https://bun.sh/docs/pm/workspaces
- Solid releases: https://github.com/solidjs/solid/releases
- Solid Vite plugin releases: https://github.com/solidjs/solid-vite-plugin/releases
- StyleX Vite integration: https://stylexjs.com/docs/learn/installation/vite/
- Effect v4 release guidance: https://effect.website/blog/releases/effect/40-beta
- TanStack Solid Table documentation: https://tanstack.com/table/latest/docs/framework/solid
- Cloudflare Workers static assets: https://developers.cloudflare.com/workers/static-assets/
- Wrangler configuration: https://developers.cloudflare.com/workers/wrangler/configuration/
