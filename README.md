<img src="public/icon.png" width="48" height="48" alt="">

# Pixelpipes

A browser-native batch and branching image editor. One shared effect tree runs across every imported image, viewable in a single window as either:

- **Tree** (`⌘1`) — a pannable, zoomable spatial canvas showing a live copy of the shared effect tree for every imported image. Hover any pipe between images to insert an effect in between (`+`), or hover any card's right edge (`+`) to extend or branch a new variation.
- **Pipes** (`⌘2`) — a batch matrix with effects as rows, images as columns, cumulative previews in table cells, hover `+` pipe insertion between rows, and a branch switcher whenever the tree has multiple branches.

Switching between **Pipes** and **Tree** keeps imported images, undo history, and the worker's 64 MiB LRU stage cache warm with zero redundant pixel recomputation. All image data and processing stay local in the browser.

## Quick start

```sh
bun install
bun run dev
```

The dev server runs at <http://localhost:5173>.

## Scripts

```sh
bun run dev             # Vite dev server (port 5173)
bun run typecheck       # TypeScript type check
bun run build           # typecheck + production Vite build
bun run preview         # serve production build (port 4173)
bun run test            # unit tests (effects, runtime, recipe tree)
bun run test:browser    # build + Playwright end-to-end tests
bun run deploy:dry-run  # build + Wrangler dry run
bun run deploy          # build + publish to Cloudflare Workers
```

Install Playwright's Chromium browser once with `bunx playwright install chromium` if not already present.

## Persistence

Pixelpipes saves your project name and effect tree in browser `localStorage` under `pixelpipes-project-v2` (and automatically migrates legacy `pixelpipes-project-v1` linear recipes). Imported image files, decoded pixels, preview Blob URLs, worker caches, and undo history stay in local memory for the current session.

See [docs/architecture.md](docs/architecture.md) for source layout, the unified `RecipeDocument` data model, and renderer caching.
