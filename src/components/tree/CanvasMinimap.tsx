import { For, createMemo } from "solid-js";
import {
  PAN_BOUNDARY_MARGIN,
  type CanvasBounds,
  type ForestLayout,
} from "../../model/tree-layout";
import { LiquidGlassLayer } from "../../ui/LiquidGlass";

const MAP_W = 184;
const MAP_H = 112;
const MAP_PAD = 8;

type Props = {
  layout: ForestLayout;
  bounds: CanvasBounds;
  pan: { x: number; y: number };
  zoom: number;
  viewport: { width: number; height: number };
  selectedNodeId: string | null;
  activeImageId?: string;
  onNavigate: (worldX: number, worldY: number) => void;
};

export function CanvasMinimap(props: Props) {
  let svgEl: SVGSVGElement | undefined;
  let dragging = false;

  const viewWorld = createMemo(() => ({
    x: -props.pan.x / props.zoom,
    y: -props.pan.y / props.zoom,
    w: props.viewport.width / props.zoom,
    h: props.viewport.height / props.zoom,
  }));

  const projection = createMemo(() => {
    const b = props.bounds;
    const v = viewWorld();
    const minX = Math.min(b.minX - PAN_BOUNDARY_MARGIN, v.x);
    const minY = Math.min(b.minY - PAN_BOUNDARY_MARGIN, v.y);
    const maxX = Math.max(b.maxX + PAN_BOUNDARY_MARGIN, v.x + v.w);
    const maxY = Math.max(b.maxY + PAN_BOUNDARY_MARGIN, v.y + v.h);
    const worldW = Math.max(1, maxX - minX);
    const worldH = Math.max(1, maxY - minY);
    const innerW = MAP_W - MAP_PAD * 2;
    const innerH = MAP_H - MAP_PAD * 2;
    const scale = Math.min(innerW / worldW, innerH / worldH);
    const offsetX = MAP_PAD + (innerW - worldW * scale) / 2;
    const offsetY = MAP_PAD + (innerH - worldH * scale) / 2;
    return { minX, minY, scale, offsetX, offsetY };
  });

  const mx = (wx: number) => {
    const p = projection();
    return p.offsetX + (wx - p.minX) * p.scale;
  };
  const my = (wy: number) => {
    const p = projection();
    return p.offsetY + (wy - p.minY) * p.scale;
  };

  const navigateFromEvent = (event: PointerEvent) => {
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const p = projection();
    const localX = ((event.clientX - rect.left) / rect.width) * MAP_W;
    const localY = ((event.clientY - rect.top) / rect.height) * MAP_H;
    props.onNavigate(
      p.minX + (localX - p.offsetX) / p.scale,
      p.minY + (localY - p.offsetY) / p.scale,
    );
  };

  return (
    <div
      class="ui-island canvas-minimap relative h-[112px] w-[184px] cursor-crosshair overflow-hidden rounded-2xl border border-border bg-background/90 shadow-[0_8px_28px_rgb(0_0_0/0.12)] max-[900px]:hidden liquid:glass-panel liquid:bg-transparent"
      aria-label="Canvas minimap"
    >
      <LiquidGlassLayer radius={16} />
      <svg
        ref={(el) => (svgEl = el)}
        class="relative z-10 block size-full touch-none"
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        role="application"
        aria-label="Minimap viewport navigator"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.stopPropagation();
          event.preventDefault();
          dragging = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          navigateFromEvent(event);
        }}
        onPointerMove={(event) => {
          if (!dragging) return;
          event.stopPropagation();
          navigateFromEvent(event);
        }}
        onPointerUp={(event) => {
          if (!dragging) return;
          dragging = false;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onPointerCancel={(event) => {
          dragging = false;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
      >
        <For each={props.layout.connectors}>
          {(line) => (
            <path
              class="fill-none stroke-[var(--muted-faint)] stroke-1 opacity-70"
              d={`M ${mx(line.x1)} ${my(line.y1)} L ${mx(line.x2)} ${my(line.y2)}`}
            />
          )}
        </For>
        <For each={props.layout.cards}>
          {(card) => {
            const selected = () =>
              props.selectedNodeId === card.nodeId &&
              props.activeImageId === card.imageId;
            return (
              <rect
                class={[
                  "minimap-card",
                  card.kind === "source"
                    ? "fill-[var(--surface-track)]"
                    : "fill-[var(--surface-hover)]",
                  selected()
                    ? "stroke-[var(--foreground)] stroke-[1.4]"
                    : "stroke-[var(--border-strong)] stroke-[0.8]",
                ]}
                x={mx(card.x)}
                y={my(card.y)}
                width={Math.max(4, card.width * projection().scale)}
                height={Math.max(3, card.height * projection().scale)}
                rx="2"
              />
            );
          }}
        </For>
        <rect
          class="minimap-viewport fill-[var(--fill-active)] stroke-[var(--foreground)] stroke-[1.2]"
          x={mx(viewWorld().x)}
          y={my(viewWorld().y)}
          width={Math.max(8, viewWorld().w * projection().scale)}
          height={Math.max(8, viewWorld().h * projection().scale)}
          rx="3"
        />
      </svg>
    </div>
  );
}
