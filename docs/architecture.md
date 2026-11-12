# Architecture

## Apps and shared packages

Each frontend is a private Bun workspace under `apps/`, with its own HTML entry, app state, source tree, public assets, Vite build, and Wrangler static-assets configuration. Shared source is bundled into each frontend by Vite; there is no hosted shared library or runtime frontend selector.

The repository root contains workspace orchestration, shared packages, tests, and documentation only. It has no root web entrypoint, Vite app, build output, or deployment target; the root `dev` command delegates to Pixelpipes in `apps/pixelpipes`.

| Workspace | Responsibility | Entry and state |
| --- | --- | --- |
| `@pixel/pixelmod` | Selected-image editor with tabs, canvas, effects list, and inspector | `apps/pixelmod/src/main.tsx`, app-local controller and presentation state |
| `@pixel/pixelpipes` | Batch editing table with cumulative image previews | `apps/pixelpipes/src/main.tsx`, app-local controller and table state |
| `@pixel/pixeltree` | Forest of source roots and one-parent effect branches | `apps/pixeltree/src/main.tsx`, app-local tree document and source mapping |
| `@pixel/effects` | Operation identifiers, numeric settings, pure processing, histogram bins | `packages/effects/src/index.ts` |
| `@pixel/image-runtime` | Pixel hashing, bounded cache, worker, asset import, renderer session, full-resolution export | `packages/image-runtime/src/index.ts` |
| `@pixel/linear-editor` | Shared linear project commands, persistence, image adapter, backend description | `packages/linear-editor/src/` |
| `@pixel/ui` | Icon controls, shared dialog/slider/toast presentation, effect metadata, histogram SVG formatting, and common reset/theme tokens | `packages/ui/src/` |

Dependency direction is enforced through each workspace manifest: effects has no browser or UI dependency; image-runtime depends on effects and Effect; linear-editor depends on effects and image-runtime and uses Solid as a peer; ui depends on effect metadata and StyleX and uses Solid as a peer; Pixelmod and Pixelpipes depend on all four shared packages; Pixeltree depends on effects, image-runtime, and ui. Workspaces use explicit package exports and `workspace:*` dependencies. Apps do not import sibling app source.

`@pixel/ui` components receive values and callbacks rather than accessing an app store. `DialogShell`, `EffectSlider`, `Toast`, `Icon`, and `IconButton` are shared. `base.css` supplies common reset rules and CSS theme properties; each frontend keeps its layout and workflow styles in its own `app.css`.

`tooling/vite.ts` creates fresh Solid and StyleX plugin instances for each app. The Solid plugin includes TSX from imported workspace source. Vite deduplicates `solid-js` and `@solidjs/web`; shared UI declares matching peer and development dependencies. App roots, assets, and ports come from the app configuration.

## Version policy

The root Bun catalog and `bun.lock` pin the shared build/runtime versions:

| Dependency | Resolved version |
| --- | --- |
| Bun used during implementation | 1.4.4 |
| `solid-js` | 2.0.0-rc.20 |
| `@solidjs/web` | 2.0.0-rc.20 |
| `@solidjs/vite-plugin` | 3.0.0-next.56 |
| `@stylexjs/stylex` | 0.19.1 |
| `@stylexjs/unplugin` | 0.19.1 |
| `effect` | 4.1.2 |
| `vite` | 8.3.5 |
| `typescript` | 7.0.2 |
| `wrangler` | 4.157.0 |

Vite 8, TypeScript 7, Solid 2 RC.20, the matching Solid Vite plugin, StyleX 0.19.1, and Effect 4.1.2 were installed together and verified with production app builds. TanStack, a task runner, a publishing toolchain, SSR, and app-to-app project transfer are not part of this implementation.

## Effects and browser processing

`@pixel/effects` is the canonical implementation of six deterministic operations: exposure, contrast, temperature, saturation, grain, and vignette. It clones source pixels, applies effects in order, clamps to 8-bit RGBA between operations, preserves alpha, and computes histogram bins. SVG path presentation stays in `@pixel/ui`.

`createRenderer` owns a session's ordered imports, decoded preview pixels, original blobs, object URLs, one lazy preview worker, and target results. It accepts `RenderRequest` objects containing `requestId`, `revision`, and independent `RenderTarget` paths. Superseded or released target responses are ignored. Full-resolution export runs in a temporary worker, which is terminated when the export succeeds or fails.

The preview worker keeps a serialized queue and a 64 MiB LRU pixel cache. Cache keys include the processing version (`pixel-v1`), a SHA-256 fingerprint of preview RGBA pixels and dimensions, and ordered processing parameters. They exclude target IDs, labels, selected nodes, and step IDs, so identical prefixes across images and branches share work. Stage Blob URLs are reference-counted across live targets. Releasing a target or asset and disposing a session releases its URLs; results from removed targets cannot return after an asynchronous worker response.

Previews are capped at 800 pixels on the longest side. Original blobs and dimensions remain session-only; export decodes the original asset and processes its full dimensions. Effect v4 represents import, persistence, and export failures at the asynchronous service boundaries; the pixel operations themselves remain synchronous and pure.

## Linear apps and persistence

Pixelmod and Pixelpipes use `@pixel/linear-editor` for step operations, undo/redo, save validation, and backend descriptions. Their app controllers and presentation state remain local. Pixelmod owns canvas pan/zoom and selected-image presentation; Pixelpipes owns the batch table. They mount their respective editors directly and contain no view switch.

Pixelmod stores recipes under `pixelmod-project-v1`. Pixelpipes stores recipes under `pixelpipes-project-v1` and migrates a valid legacy `pixelpipes-project` value only if the new key is absent. The old value is retained. Invalid or incompatible data falls back to the default recipe. `localStorage` contains only project names and effect settings, not image files or render state.

## Pixeltree document and commands

Pixeltree persists a version 1 forest with one source root per imported image and effect nodes with exactly one parent. `sourceId` values belong to the document. A separate session-only map connects them to live renderer asset IDs. Restored roots whose files are not present remain visible and offer **Relink image**; relinking is explicit and recalculates affected previews.

The pure model in `apps/pixeltree/src/tree/model.ts` validates IDs, roots, parent references, source references, and cycles. `resolvePath` produces the ordered source-to-node effect recipe. Adding an effect creates a child; repeating on a parent makes a sibling. Duplicating copies settings as a sibling with a new ID and no children. Updating an effect recomputes its descendants. Deleting an effect removes its descendants and selects its parent. Source removal is separate.

Undo and redo keep up to 50 document snapshots. Slider gestures share one checkpoint. Selection and layout are presentation state. Import, source removal, and relinking clear history so undo cannot restore a released asset handle. The layered layout uses subtree leaf counts to allocate vertical space, with depth laid out horizontally and SVG connectors behind keyboard-accessible HTML cards. There is no arbitrary graph rewiring, merge node, zoom system, or minimap.

## Verification and deployment

`bun run typecheck`, `bun run test`, and `bun run build` operate on the workspaces. `bun run test:browser` builds all three apps and runs Playwright against their production preview servers, exercising each built worker asset. The app-local `deploy:dry-run` scripts build and run Wrangler's dry run against the app's `wrangler.jsonc`; they do not publish. Root deploy commands target one app at a time.

Final implementation checks passed: frozen-lockfile installation; root typecheck; 31 unit tests; production builds for all three apps; six production browser tests covering editor flows, branch behavior, pixel output, alpha, export dimensions, and relinking; and dry runs for all three Worker configurations.

Sources, preview pixels, Blob URLs, undo history, and render status are session-only. Cross-app recipe transfer is follow-up work; recipes in one app are not represented as compatible with another app's storage namespace.
