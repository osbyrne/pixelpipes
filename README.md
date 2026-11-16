<img src="apps/pixelpipes/public/icon.svg" width="48" height="48" alt="">

# Pixel image editors

This Bun monorepo contains three standalone frontends that share the same pixel effects and browser renderer:

- **Pixelpipes** — a batch editor with effects as rows, images as columns, and cumulative previews in table cells.
- **Pixelmod** — a selected-image editor with image tabs, a canvas, an effects list, and an inspector.
- **Pixeltree** — a branching editor that displays source images, effect paths, and sibling variations together.

Each app has its own entry point, state, public assets, production build, and Cloudflare Worker configuration. Processing and image data stay in the browser; there is no account or server-side processing service.

The repository root is workspace tooling and documentation only; it has no Vite app or deployment target. `bun run dev` starts all three apps plus a small local launcher page with a button for each.

## Quick start

```sh
bun install
bun run dev
```

Open the launcher at `http://localhost:5172` and pick an app. To run a single app on its own:

```sh
bun run dev:pixelpipes  # http://localhost:5173
bun run dev:pixelmod    # http://localhost:5174
bun run dev:pixeltree   # http://localhost:5175
```

To reach the apps from another machine, install `cloudflared` and run:

```sh
bun run dev --remote             # launcher + all three apps, one Quick Tunnel each
bun run dev:pixelmod --remote    # or a single app
```

Each server gets its own public `https://*.trycloudflare.com` URL, printed in the terminal. Open the launcher's URL; its buttons link to the apps' tunnel URLs (reload if one still says "starting"). Hot reload works through the tunnels. Anyone with a URL can open that preview. Ctrl+C stops Vite, the launcher, and every tunnel.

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

Pixelmod and Pixelpipes save project names and ordered effect settings in browser `localStorage`. Pixeltree saves its tree document, source filenames, and effect settings under `pixeltree-project-v1`.

Imported image files, decoded pixels, preview URLs, render results, worker caches, and undo history exist only in the current browser session. Reloading requires reimporting images. Pixeltree retains source nodes after reload and offers an explicit **Relink image** action; it never treats a matching filename as proof that a file is the same image. The apps do not share project storage or cross-app import/export.

The bundled dune photograph is from [Unsplash](https://images.unsplash.com/photo-1473580044384-7ba9967e16a0). Pixelmod and Pixelpipes load their local copies as explicit app configuration; Pixeltree starts empty.

See [docs/architecture.md](docs/architecture.md) for package boundaries, cache ownership, version choices, and tree behavior.
