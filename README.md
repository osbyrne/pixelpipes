<img src="assets/icon.svg" width="48" height="48" alt="">

# Pixelpipes

A non-destructive image editor built around a zoomable editing pipeline. Import an image, connect adjustments, and keep every decision editable.

Built with **Bun**, **Solid 2.0 RC**, **StyleX**, **Effect 4**, and a dedicated image-processing **Web Worker**. No backend or account is required.

## Run

```sh
bun install
bun run dev
```

Open the local Vite URL (normally http://localhost:5173).

To open the live development page from any device, install
[cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
and run:

```sh
bun run dev --remote
```

This starts Vite on localhost and a Cloudflare Quick Tunnel. Open the printed
`https://….trycloudflare.com` URL; anyone with this link can access the dev server.
Live reload stays enabled. Ctrl+C stops both processes. The URL changes each time
the tunnel starts, and both processes must stay running (use tmux when working
over SSH). Vite options can still be passed, for example `bun run dev --remote --port 5174`.

```sh
bun run build       # Type-check and create a production build
bun run preview     # Serve the production build
bun run test        # Pixel-processing and editor-state tests
bun run test:browser # Browser smoke tests; start the dev server first
```

Unit tests resolve Solid’s browser runtime to exercise reactive state updates.

Install Chromium once with `bunx playwright install chromium` before browser tests. Set `APP_URL` to test another server.

## Editing

- Import PNG, JPEG, WebP, or other browser-supported raster images with the import button or by dropping them onto the canvas.
- Add exposure, contrast, temperature, saturation, film grain, and vignette steps.
- Select a step to adjust it. Toggle its eye/switch to bypass it, use the inspector arrows to reorder it, or delete it.
- Zoom the pipeline with its controls or Command/Ctrl + scroll. Scroll horizontally to explore longer pipelines.
- Zoom and pan the image, toggle a composition grid, or compare the final output with the original.
- Export PNG or JPEG at the original image dimensions. Export runs in its own worker.
- Rename your project and use undo/redo or edit history to revisit changes.

Keyboard shortcuts: Command/Ctrl + O to import, Command/Ctrl + K to add a step, Command/Ctrl + Z to undo, Command/Ctrl + Shift + Z to redo, `\` to compare, `+`/`-` to zoom, and `0` to fit.

## Architecture and current scope

Solid 2 uses the separate `@solidjs/web` renderer and two-argument reactive effects. StyleX compiles workspace layout and shared controls to atomic CSS; the CSS entrypoint supplies the reset and detailed component styles. Effect handles storage and asynchronous export failures.

The entry point in `src/main.tsx` only mounts the application. `src/App.tsx` composes the workspace panels in `src/components/`. A typed Solid context shares one editor instance across those panels. `src/editor/project.ts` owns editing actions, persistence, and undo/redo; `image.ts` owns image loading and preview-worker cleanup; `export.ts` exports full-resolution image blobs. `create-editor.ts` composes those services with viewport state, keyboard shortcuts, and notifications. Views use editor actions instead of changing history stacks directly.

`src/pipeline.ts` is a deterministic, source-preserving pixel processor. The pipeline applies edits in order, clamps each output to 8-bit RGBA, and preserves alpha. `src/processor.worker.ts` keeps processing off the main thread. Interactive previews have a maximum dimension of 1600 pixels, while exports use full resolution. A Rust/WASM implementation can replace the processor if future operations need it; the current adjustments use JavaScript.

Project names and editing steps persist in localStorage. Imported image bytes and undo history are session-only; reimport the source after refreshing. Images never upload to a server. This is an initial raster editing workspace: brushes, masks, compositing, text tools, RAW development, and color-managed workflows are not implemented. Desktop and tablet layouts are supported; small screens use a minimum-width workspace.

The bundled desert photograph is from [Unsplash](https://images.unsplash.com/photo-1473580044384-7ba9967e16a0), served locally at runtime. Fonts use Google Fonts with system fallbacks.
