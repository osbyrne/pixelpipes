<img src="apps/pixelpipes/public/icon.svg" width="48" height="48" alt="">

# Pixel image editors

This Bun monorepo contains three standalone frontends that share the same pixel effects and browser renderer:

- **Pixelpipes** — a batch editor with effects as rows, images as columns, and cumulative previews in table cells.
- **Pixelmod** — a selected-image editor with image tabs, a canvas, an effects list, and an inspector.
- **Pixeltree** — a branching editor that displays source images, effect paths, and sibling variations together.

Each app has its own entry point, state, public assets, production build, and Cloudflare Worker configuration. Processing and image data stay in the browser; there is no account or server-side processing service.

The repository root holds shared packages, workspace tooling, tests, and documentation only. It has no app, dev server, or deployment target of its own: every app is run, built, and deployed from inside its own directory under `apps/`.

## Quick start

```sh
bun install          # once, from the repository root
cd apps/pixelpipes   # or apps/pixelmod, apps/pixeltree
bun run dev
```

| App        | Directory         | Dev server              |
| ---------- | ----------------- | ----------------------- |
| Pixelpipes | `apps/pixelpipes` | <http://localhost:5173> |
| Pixelmod   | `apps/pixelmod`   | <http://localhost:5174> |
| Pixeltree  | `apps/pixeltree`  | <http://localhost:5175> |

Inside an app directory, these scripts are available:

```sh
bun run dev             # Vite dev server
bun run typecheck
bun run build           # typecheck + production build
bun run preview         # serve the production build
bun run deploy:dry-run  # build + Wrangler dry run
bun run deploy          # build + publish to Cloudflare Workers
```

## Workspace checks

From the repository root:

```sh
bun run typecheck
bun run test
bun run test:browser
```

`test:browser` builds every app, then runs Playwright against their production previews. Browser tests manage their own preview servers. Install the Playwright browser once with `bunx playwright install chromium` if the environment does not already have it.

The intended `workers.dev` URLs, for the configured account subdomain, are:

- Pixelmod: <https://pixelmod.osbyrne.workers.dev>
- Pixelpipes: <https://pixelpipes.osbyrne.workers.dev>
- Pixeltree: <https://pixeltree.osbyrne.workers.dev>

Deployment requires Cloudflare credentials. Dry runs do not publish. Production deployment is a separate action.

## Persistence

Pixelmod and Pixelpipes save project names and ordered effect settings in browser `localStorage`. Pixeltree saves its tree document, source filenames, and effect settings under `pixeltree-project-v1`.

Imported image files, decoded pixels, preview URLs, render results, worker caches, and undo history exist only in the current browser session. Reloading requires reimporting images. Pixeltree retains source nodes after reload and offers an explicit **Relink image** action; it never treats a matching filename as proof that a file is the same image. The apps do not share project storage or cross-app import/export.

The bundled dune photograph is from [Unsplash](https://images.unsplash.com/photo-1473580044384-7ba9967e16a0). Pixelmod and Pixelpipes load their local copies as explicit app configuration; Pixeltree starts empty.

See [docs/architecture.md](docs/architecture.md) for package boundaries, cache ownership, version choices, and tree behavior.
