import { Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "@pixel/ui/Icon";
import { useEditor } from "../editor/context";
import { IconButton } from "@pixel/ui/IconButton";
export function Canvas() {
  const {
    steps,
    filename,
    imageUrl,
    preview,
    before,
    zoom,
    busy,
    showGrid,
    pan,
    tool,
    importFiles,
    setBefore,
    setZoom,
    setPan,
    setTool,
  } = useEditor();
  let drag: {
    x: number;
    y: number;
    px: number;
    py: number;
  } | null = null;
  return (
    <>
      <div class="canvas-top">
        <div>
          <span class="filename">{filename()}</span>
          <span class="file-tag">
            {filename().split(".").at(-1)?.toUpperCase()}
          </span>
        </div>
        <div class="canvas-mode">
          <span class="live-dot" />
          {busy() ? "Rendering…" : "Live preview"}
          <span class="separator" />
          <IconButton
            name="split"
            title="Toggle original preview (\)"
            onClick={() => setBefore((v) => !v)}
            active={before()}
          />
        </div>
      </div>
      <div
        {...stylex.attrs(s.canvas)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void importFiles(e.dataTransfer?.files || null);
        }}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setZoom((z) =>
              Math.max(25, Math.min(300, z + (e.deltaY > 0 ? -10 : 10))),
            );
          }
        }}
        onPointerDown={(e) => {
          if (tool() === "hand") {
            drag = { x: e.clientX, y: e.clientY, px: pan().x, py: pan().y };
            e.currentTarget.setPointerCapture(e.pointerId);
          }
        }}
        onPointerMove={(e) => {
          if (drag)
            setPan({
              x: drag.px + e.clientX - drag.x,
              y: drag.py + e.clientY - drag.y,
            });
        }}
        onPointerUp={() => (drag = null)}
        style={{ cursor: tool() === "hand" ? "grab" : "default" }}
      >
        <div class="canvas-ruler ruler-top">
          <span>0</span>
          <span>400</span>
          <span>800</span>
          <span>1200</span>
          <span>1600</span>
          <span>1920</span>
        </div>
        <div class="ruler-left">
          <span>0</span>
          <span>400</span>
          <span>800</span>
          <span>1200</span>
        </div>
        <div
          class="image-stage"
          style={{
            transform: `translate(${pan().x}px,${pan().y}px) scale(${zoom() / 100})`,
          }}
        >
          <img
            class="main-image"
            src={before() ? imageUrl() : preview() || imageUrl()}
            alt={`${filename()} ${before() ? "original" : "final output"}`}
            draggable={false}
          />
          <Show when={showGrid()}>
            <div class="composition-grid">
              <i />
              <i />
              <i />
              <i />
            </div>
          </Show>
          <Show when={before()}>
            <span class="original-label">ORIGINAL</span>
          </Show>
        </div>
        <div class="canvas-corner">
          {before() ? "Original image" : "Final output"}
          <span> / </span>
          {steps().filter((x) => x.enabled).length} active steps
        </div>
        <div class="canvas-tools">
          <IconButton
            name="pointer"
            title="Select tool"
            onClick={() => setTool("pointer")}
            active={tool() === "pointer"}
          />
          <IconButton
            name="hand"
            title="Pan image"
            onClick={() => setTool("hand")}
            active={tool() === "hand"}
          />
          <span class="tool-divider" />
          <IconButton
            name="minus"
            title="Zoom out"
            onClick={() => setZoom((z) => Math.max(25, z - 25))}
          />
          <button
            class="zoom-label"
            title="Reset zoom"
            onClick={() => {
              setZoom(100);
              setPan({ x: 0, y: 0 });
            }}
          >
            {zoom()}%<Icon name="down" size={11} />
          </button>
          <IconButton
            name="plus"
            title="Zoom in"
            onClick={() => setZoom((z) => Math.min(300, z + 25))}
          />
          <span class="tool-divider" />
          <IconButton
            name="fit"
            title="Fit image"
            onClick={() => {
              setZoom(100);
              setPan({ x: 0, y: 0 });
            }}
          />
        </div>
      </div>
    </>
  );
}
