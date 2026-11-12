<img src="apps/pixelpipes/public/icon.svg" width="48" height="48" alt="">

# Pixel image editors

This Bun monorepo contains three standalone frontends that share the same pixel effects and browser renderer:

- **Pixelpipes** — a batch editor with effects as rows, images as columns, and cumulative previews in table cells.
- **Pixelmod** — a selected-image editor with image tabs, a canvas, an effects list, and an inspector.
- **Pixeltree** — a branching editor that displays source images, effect paths, and sibling variations together.

Each app has its own entry point, state, public assets, production build, and Cloudflare Worker configuration. Processing and image data stay in the browser; there is no account or server-side processing service.

The repository root is workspace tooling and documentation only; it has no web entrypoint, Vite app, or deployment target. `bun run dev` is a convenience alias for the Pixelpipes app under `apps/pixelpipes`.

## Quick start

```sh
bun install
bun run dev
```

Pixelpipes starts at `http://localhost:5173`. Run the other apps separately:

```sh
bun run dev:pixelpipes  # http://localhost:5173
bun run dev:pixelmod    # http://localhost:5174
bun run dev:pixeltree   # http://localhost:5175
bun run dev:all         # all three, with coordinated signal handling
```

To expose Pixelpipes through a Cloudflare Quick Tunnel, install `cloudflared` and run:

```sh
bun run dev:pixelpipes --remote
```

Tunnel mode binds to the requested app port with strict port checking. Ctrl+C stops Vite and the tunnel process.

## Commands

```sh
bun install
bun run typecheck
bun run test
bun run build
bun run test:browser
```

`build` typechecks and builds all three apps. `test:browser` builds the apps first, then runs Playwright against their production previews. Browser tests manage their own preview servers. Install the Playwright browser once with `bunx playwright install chromium` if the environment does not already have it.

Each app also has `dev`, `typecheck`, `build`, `preview`, `deploy:dry-run`, and `deploy` scripts. Root deployment commands address one app at a time:

```sh
bun run deploy:pixelmod:dry-run
bun run deploy:pixelpipes:dry-run
bun run deploy:pixeltree:dry-run
bun run deploy:pixelmod
bun run deploy:pixelpipes
bun run deploy:pixeltree
```

The intended `workers.dev` URLs, for the configured account subdomain, are:

- Pixelmod: <https://pixelmod.osbyrne.workers.dev>
- Pixelpipes: <https://pixelpipes.osbyrne.workers.dev>
- Pixeltree: <https://pixeltree.osbyrne.workers.dev>

Deployment requires Cloudflare credentials. Dry runs do not publish. Production deployment is a separate action.

## Persistence

Pixelmod and Pixelpipes save project names and ordered effect settings in browser `localStorage`. Pixelpipes migrates a valid legacy `pixelpipes-project` recipe only when `pixelpipes-project-v1` is absent, and leaves the legacy value intact. Pixeltree saves its tree document, source filenames, and effect settings under `pixeltree-project-v1`.

Imported image files, decoded pixels, preview URLs, render results, worker caches, and undo history exist only in the current browser session. Reloading requires reimporting images. Pixeltree retains source nodes after reload and offers an explicit **Relink image** action; it never treats a matching filename as proof that a file is the same image. The apps do not share project storage or cross-app import/export.

The bundled dune photograph is from [Unsplash](https://images.unsplash.com/photo-1473580044384-7ba9967e16a0). Pixelmod and Pixelpipes load their local copies as explicit app configuration; Pixeltree starts empty.

See [docs/architecture.md](docs/architecture.md) for package boundaries, cache ownership, version choices, and tree behavior.
