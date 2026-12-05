import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
} from "solid-js";
import { Icon } from "../ui/Icon";
import { LiquidAction, LiquidGlassLayer } from "../ui/LiquidGlass";
import { useEditor } from "../editor/context";
import {
  ROOT_NODE_ID,
  formatStepValue,
  getChildren,
  resolvePath,
} from "../model/recipe-tree";
import { DEFAULT_EXPORT_CONFIG } from "../effects";
import { resolveExportFilename } from "../runtime";
import { effectPresentation } from "../ui/effect-presentation";
import {
  clampCanvasPan,
  getForestBounds,
  layoutForest,
  type TreeConnector,
} from "../model/tree-layout";
import {
  EffectPickerMenu,
  createEffectPickerController,
} from "./EffectPickerPopover";
import { TreeInspector } from "./tree/TreeInspector";
import { CanvasMinimap } from "./tree/CanvasMinimap";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 64;
const DEFAULT_PAN = { x: 320, y: 92 };
const clampZoom = (value: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));

function stepZoom(current: number, direction: 1 | -1): number {
  if (direction === 1) {
    return current < 2 ? current + 0.15 : current * 1.5;
  }
  return current <= 2.15 ? current - 0.15 : current / 1.5;
}

const floatingHandleClass =
  "absolute grid size-7 place-items-center rounded-full border border-border-strong bg-surface text-foreground shadow-[0_4px_12px_rgb(0_0_0/0.14)] opacity-0 transition-[opacity,background-color,border-color,color,box-shadow] duration-150 ease-spring hover:border-primary hover:bg-primary hover:text-primary-foreground liquid:glass-pill liquid:hover:border-primary liquid:hover:bg-primary liquid:hover:bg-none liquid:hover:text-primary-foreground";

export function TreeWorkspace() {
  const e = useEditor();
  const [pan, setPan] = createSignal({ ...DEFAULT_PAN });
  const [zoom, setZoom] = createSignal(1);
  const [panning, setPanning] = createSignal(false);
  const [hoveredEdgeKey, setHoveredEdgeKey] = createSignal<string | null>(null);
  const [viewportSize, setViewportSize] = createSignal({ width: 0, height: 0 });
  const picker = createEffectPickerController();

  let viewportEl: HTMLDivElement | undefined;
  let dragOrigin: {
    pointerX: number;
    pointerY: number;
    panX: number;
    panY: number;
    moved: boolean;
  } | null = null;

  const imageById = createMemo(
    () => new Map(e.images().map((image) => [image.id, image])),
  );
  const layout = createMemo(() => layoutForest(e.document(), e.images()));
  const bounds = createMemo(() => getForestBounds(layout()));

  const measureViewport = () => {
    const rect = viewportEl?.getBoundingClientRect();
    return rect && rect.width > 0 && rect.height > 0
      ? { width: rect.width, height: rect.height }
      : viewportSize();
  };

  const inspectorInset = createMemo(() => {
    const vp = viewportSize();
    return e.selectedNodeId() !== null && vp.width > 900 ? 292 : 0;
  });

  const setClampedPan = (next: { x: number; y: number }, nextZoom = zoom()) => {
    const vp = measureViewport();
    const inset = e.selectedNodeId() !== null && vp.width > 900 ? 292 : 0;
    setPan(clampCanvasPan(next, nextZoom, vp, bounds(), undefined, inset));
  };

  onSettled(() => {
    if (!viewportEl) return;
    const sync = () => {
      const rect = viewportEl?.getBoundingClientRect();
      if (rect) setViewportSize({ width: rect.width, height: rect.height });
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(viewportEl);
    return () => observer.disconnect();
  });

  createEffect(
    () => [bounds(), viewportSize(), zoom(), inspectorInset()] as const,
    ([b, vp, z, inset]) => {
      if (!b || vp.width <= 0 || vp.height <= 0) return;
      const current = pan();
      const clamped = clampCanvasPan(current, z, vp, b, undefined, inset);
      if (clamped.x !== current.x || clamped.y !== current.y) {
        setPan(clamped);
      }
    },
  );

  const zoomAt = (nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const prevZoom = zoom();
    const nextZoom = clampZoom(nextZoomRaw);
    if (nextZoom === prevZoom) return;
    const rect = viewportEl?.getBoundingClientRect();
    const anchorX =
      rect && clientX !== undefined
        ? clientX - rect.left
        : (rect?.width ?? 0) / 2;
    const anchorY =
      rect && clientY !== undefined
        ? clientY - rect.top
        : (rect?.height ?? 0) / 2;
    const ratio = nextZoom / prevZoom;
    const currentPan = pan();
    setZoom(nextZoom);
    setClampedPan(
      {
        x: anchorX - (anchorX - currentPan.x) * ratio,
        y: anchorY - (anchorY - currentPan.y) * ratio,
      },
      nextZoom,
    );
  };

  const resetView = () => {
    setZoom(1);
    setClampedPan({ ...DEFAULT_PAN }, 1);
  };

  const fitView = () => {
    if (!viewportEl) return;
    const rect = viewportEl.getBoundingClientRect();
    const forest = layout();
    if (!rect.width || !rect.height || !forest.width || !forest.height) return;
    const leftInset = rect.width > 900 ? 316 : 24;
    const topInset = 82;
    const rightInset = 28;
    const bottomInset = 76;
    const usableW = Math.max(200, rect.width - leftInset - rightInset);
    const usableH = Math.max(200, rect.height - topInset - bottomInset);
    const fitZoom = clampZoom(
      Math.min(1, usableW / forest.width, usableH / forest.height),
    );
    setZoom(fitZoom);
    setClampedPan(
      {
        x: leftInset + Math.max(0, (usableW - forest.width * fitZoom) / 2),
        y: topInset + Math.max(0, (usableH - forest.height * fitZoom) / 2),
      },
      fitZoom,
    );
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 && event.button !== 1) return;
    const target = event.target as HTMLElement | null;
    if (
      event.button === 0 &&
      target?.closest(
        "button, input, select, .tree-node-card, .ui-island, .tree-inspector, .canvas-controls, .effect-picker-popover",
      )
    ) {
      return;
    }
    event.preventDefault();
    picker.close();
    setPanning(true);
    dragOrigin = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      panX: pan().x,
      panY: pan().y,
      moved: false,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragOrigin) return;
    const dx = event.clientX - dragOrigin.pointerX;
    const dy = event.clientY - dragOrigin.pointerY;
    if (!dragOrigin.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      dragOrigin.moved = true;
    }
    setClampedPan({
      x: dragOrigin.panX + dx,
      y: dragOrigin.panY + dy,
    });
  };

  const endPan = (event: PointerEvent, allowDeselect = false) => {
    if (!dragOrigin) return;
    const shouldDeselect =
      allowDeselect && !dragOrigin.moved && event.button === 0;
    dragOrigin = null;
    setPanning(false);
    const el = event.currentTarget as HTMLElement;
    if (el.hasPointerCapture(event.pointerId)) {
      el.releasePointerCapture(event.pointerId);
    }
    if (shouldDeselect) e.clearSelection();
  };

  const onWheel = (event: WheelEvent) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest(".tree-inspector")) return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-event.deltaY * 0.008);
      zoomAt(zoom() * factor, event.clientX, event.clientY);
    } else {
      const prev = pan();
      setClampedPan({
        x: prev.x - event.deltaX,
        y: prev.y - event.deltaY,
      });
    }
  };

  const openInsertPicker = (
    event: MouseEvent,
    line: TreeConnector,
    childName: string,
  ) => {
    event.stopPropagation();
    void picker.open({
      anchor: event.currentTarget as HTMLElement,
      payload: {
        title: "Insert effect",
        subtitle: `Place before ${childName}`,
        onSelect: (operation) => {
          e.insertBetween(line.parentNodeId, line.nodeId, operation);
        },
      },
    });
  };

  const openBranchPicker = (
    event: MouseEvent,
    nodeId: string,
    label: string,
    hasChildren: boolean,
  ) => {
    event.stopPropagation();
    void picker.open({
      anchor: event.currentTarget as HTMLElement,
      payload: {
        title: hasChildren ? "Add new branch" : "Add effect",
        subtitle: hasChildren
          ? `Branch a new variation from ${label}`
          : `Continue from ${label}`,
        onSelect: (operation) => {
          e.addEffect(operation, nodeId);
        },
      },
    });
  };

  const handleEdgePointerLeave = (key: string, event: PointerEvent) => {
    const next = event.relatedTarget as Element | null;
    if (next?.getAttribute?.("data-edge-key") === key) return;
    setHoveredEdgeKey((prev) => (prev === key ? null : prev));
  };

  const gridSize = () => Math.max(10, Math.min(88, 22 * zoom()));

  return (
    <section
      class="relative flex min-h-0 flex-1 flex-col bg-background"
      aria-label="Image effect tree"
    >
      <div
        ref={(el) => (viewportEl = el)}
        class={[
          "tree-canvas-viewport relative min-h-0 min-w-0 flex-1 touch-none overflow-hidden bg-background bg-[radial-gradient(var(--canvas-dot)_1px,transparent_1px)]",
          panning() ? "cursor-grabbing select-none" : "cursor-grab",
        ]}
        aria-label="Interactive effect canvas"
        style={{
          "background-position": `${pan().x}px ${pan().y}px`,
          "background-size": `${gridSize()}px ${gridSize()}px`,
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => endPan(event, true)}
        onPointerCancel={(event) => endPan(event, false)}
        onWheel={onWheel}
      >
        <Show
          when={e.images().length}
          fallback={
            <Show
              when={!e.restoringImages()}
              fallback={
                <div class="tree-restoring relative z-10 flex min-h-full flex-col items-center justify-center p-8 text-center">
                  <span class="rounded-full border border-border bg-background/90 px-4 py-2 text-[12px] text-foreground-soft liquid:glass-pill">
                    Restoring workspace…
                  </span>
                </div>
              }
            >
              <div class="tree-empty relative z-10 flex min-h-full flex-col items-center justify-center p-8 text-center">
                <span class="grid size-15 place-items-center rounded-[20px] border border-border bg-surface-raised text-foreground-soft shadow-[0_8px_24px_-8px_rgb(0_0_0/0.08)] liquid:glass-card">
                  <Icon name="layers" size={28} />
                </span>
                <h1 class="mt-5 mb-2 max-w-[460px] font-sans text-[clamp(22px,3vw,30px)] font-semibold tracking-[-0.03em] text-foreground">
                  One effect tree across every image.
                </h1>
                <p class="mt-0 mb-6 max-w-[420px] leading-relaxed text-foreground-soft">
                  Import, drop, or paste images onto the canvas, then hover any
                  image or pipe to insert effects or spawn new branches.
                </p>
                <LiquidAction>
                  <button
                    type="button"
                    class="relative z-10 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-transparent px-5 text-[13px] font-medium whitespace-nowrap text-foreground transition-transform duration-150 ease-spring active:scale-[0.97]"
                    onClick={e.openImport}
                  >
                    <Icon name="plus" size={16} /> Import images
                  </button>
                </LiquidAction>
              </div>
            </Show>
          }
        >
          <div
            class="tree-canvas-world relative origin-top-left will-change-transform"
            data-zoom={zoom().toFixed(2)}
            data-pan-x={Math.round(pan().x)}
            data-pan-y={Math.round(pan().y)}
            style={{
              width: `${layout().width}px`,
              height: `${layout().height}px`,
              transform: `translate(${pan().x}px, ${pan().y}px) scale(${zoom()})`,
              "--canvas-zoom": String(zoom()),
            }}
          >
            <svg
              class="pointer-events-none absolute inset-0 overflow-visible"
              width={layout().width}
              height={layout().height}
              aria-hidden="true"
            >
              <For each={layout().connectors}>
                {(line) => {
                  const d = () =>
                    `M ${line.x1} ${line.y1} C ${line.x1 + 54} ${line.y1}, ${line.x2 - 54} ${line.y2}, ${line.x2} ${line.y2}`;
                  const highlighted = () => hoveredEdgeKey() === line.key;
                  return (
                    <g>
                      <path
                        class={[
                          "fill-none transition-[stroke,stroke-width] duration-150",
                          highlighted()
                            ? "stroke-[var(--foreground)] stroke-[2.5]"
                            : "stroke-[var(--muted-faint)] stroke-[2]",
                        ]}
                        d={d()}
                      />
                      <path
                        data-edge-key={line.key}
                        class="pointer-events-stroke cursor-pointer fill-none stroke-transparent stroke-[26]"
                        d={d()}
                        onPointerEnter={() => setHoveredEdgeKey(line.key)}
                        onPointerLeave={(event) =>
                          handleEdgePointerLeave(line.key, event)
                        }
                      />
                    </g>
                  );
                }}
              </For>
            </svg>

            <For each={layout().connectors}>
              {(line) => {
                const midX = () => (line.x1 + line.x2) / 2;
                const midY = () => (line.y1 + line.y2) / 2;
                const childName = () =>
                  e.nodeById().get(line.nodeId)?.step.name ?? "effect";
                const imageName = () =>
                  imageById().get(line.imageId)?.filename ?? "image";
                const visible = () => hoveredEdgeKey() === line.key;
                return (
                  <button
                    type="button"
                    data-edge-key={line.key}
                    class={[
                      floatingHandleClass,
                      "z-[3] -translate-x-1/2 -translate-y-1/2 hover:opacity-100 focus-visible:opacity-100",
                      visible() ? "opacity-100" : "opacity-0",
                    ]}
                    style={{ left: `${midX()}px`, top: `${midY()}px` }}
                    aria-label={`Insert effect before ${childName()} on ${imageName()}`}
                    title={`Insert effect before ${childName()}`}
                    onPointerEnter={() => setHoveredEdgeKey(line.key)}
                    onPointerLeave={(event) =>
                      handleEdgePointerLeave(line.key, event)
                    }
                    onClick={(event) =>
                      openInsertPicker(event, line, childName())
                    }
                  >
                    <Icon name="plus" size={14} />
                  </button>
                );
              }}
            </For>

            <For each={layout().cards}>
              {(card) => {
                const image = () => imageById().get(card.imageId);
                const node = () =>
                  card.kind === "effect"
                    ? e.nodeById().get(card.nodeId)
                    : undefined;
                const render = () => {
                  const img = image();
                  return img
                    ? e.getNodeRender(img, card.nodeId)
                    : { status: "pending" as const, url: "" };
                };
                const isExactSelected = () =>
                  e.selectedNodeId() === card.nodeId &&
                  e.activeImage()?.id === card.imageId;
                const isLinkedSelected = () =>
                  e.selectedNodeId() === card.nodeId &&
                  e.activeImage()?.id !== card.imageId;
                const hasChildren = () =>
                  getChildren(e.document(), card.nodeId).length > 0;
                const cardLabel = () =>
                  card.kind === "source"
                    ? (image()?.filename ?? "source")
                    : (node()?.step.name ?? "effect");
                const appliedNames = () =>
                  card.kind === "effect"
                    ? (resolvePath(e.document(), card.nodeId)?.steps ?? [])
                        .filter((step) => step.enabled)
                        .map((step) => step.name)
                    : [];

                return (
                  <article
                    data-image-id={card.imageId}
                    data-node-id={card.nodeId}
                    class={[
                      "tree-node-card group/card absolute z-[1] overflow-visible rounded-none bg-transparent hover:z-[2]",
                      card.kind,
                      isExactSelected() && "selected",
                      isLinkedSelected() && "linked-selected",
                    ]}
                    style={{
                      left: `${card.x}px`,
                      top: `${card.y}px`,
                      width: `${card.width}px`,
                      height: `${card.height}px`,
                    }}
                  >
                    <Show
                      when={card.kind === "source"}
                      fallback={
                        <Show when={node()}>
                          {(effectNode) => (
                            <button
                              class={[
                                "tree-node-pill absolute bottom-[calc(100%+8px)] left-0 flex max-w-[max(100%,220px)] cursor-pointer flex-col gap-0.5 rounded-2xl border bg-background/90 px-2.5 py-1.5 text-left shadow-[0_4px_12px_rgb(0_0_0/0.12)] transition-[border-color,box-shadow] duration-150 liquid:glass-pill",
                                isExactSelected()
                                  ? "border-foreground liquid:border-foreground"
                                  : "border-border group-hover/card:border-border-strong liquid:group-hover/card:border-glass-edge-strong",
                              ]}
                              type="button"
                              onClick={() =>
                                e.selectNode(card.nodeId, card.imageId)
                              }
                            >
                              <span class="flex min-w-0 items-center gap-1.5">
                                <strong class="truncate text-[11px] font-semibold text-foreground">
                                  {effectNode().step.name}
                                </strong>
                                <span class="shrink-0 rounded-full bg-surface px-1.5 py-px text-[9px] whitespace-nowrap text-foreground-soft tabular-nums liquid:bg-[color-mix(in_srgb,var(--foreground)_9%,transparent)]">
                                  {formatStepValue(effectNode().step)}
                                </span>
                              </span>
                              <span class="truncate text-[9px] leading-[1.3] text-muted">
                                {effectNode().step.type === "export"
                                  ? resolveExportFilename(
                                      effectNode().step.exportConfig ??
                                        DEFAULT_EXPORT_CONFIG,
                                      {
                                        sourceFilename:
                                          image()?.filename ?? "image.png",
                                        pipelineName: e.document().name,
                                        width:
                                          render().logicalWidth ??
                                          image()?.width,
                                        height:
                                          render().logicalHeight ??
                                          image()?.height,
                                      },
                                    )
                                  : effectPresentation[effectNode().step.type]
                                      .description}
                              </span>
                              <Show when={appliedNames().length > 0}>
                                <span class="truncate text-[9px] leading-[1.3] font-medium text-foreground-soft">
                                  {appliedNames().join(" → ")}
                                </span>
                              </Show>
                            </button>
                          )}
                        </Show>
                      }
                    >
                      <Show when={image()}>
                        {(img) => (
                          <button
                            class={[
                              "tree-node-pill absolute bottom-[calc(100%+8px)] left-0 flex max-w-[max(100%,220px)] cursor-pointer flex-col gap-0.5 rounded-2xl border bg-background/90 px-2.5 py-1.5 text-left shadow-[0_4px_12px_rgb(0_0_0/0.12)] transition-[border-color,box-shadow] duration-150 liquid:glass-pill",
                              isExactSelected()
                                ? "border-foreground liquid:border-foreground"
                                : "border-border group-hover/card:border-border-strong liquid:group-hover/card:border-glass-edge-strong",
                            ]}
                            type="button"
                            onClick={() => e.selectNode(ROOT_NODE_ID, img().id)}
                          >
                            <span class="flex min-w-0 items-center gap-1.5">
                              <strong class="truncate text-[11px] font-semibold text-foreground">
                                {img().filename}
                              </strong>
                              <span class="shrink-0 rounded-full bg-surface px-1.5 py-px text-[9px] whitespace-nowrap text-foreground-soft tabular-nums liquid:bg-[color-mix(in_srgb,var(--foreground)_9%,transparent)]">
                                {img().width} × {img().height}
                              </span>
                            </span>
                            <span class="truncate text-[9px] leading-[1.3] text-muted">
                              Original image
                            </span>
                          </button>
                        )}
                      </Show>
                    </Show>

                    <div
                      class={[
                        "tree-node-inner relative size-full overflow-hidden rounded-none transition-shadow duration-150",
                        isExactSelected()
                          ? "shadow-[0_0_0_2px_var(--foreground),var(--glass-float-shadow)]"
                          : isLinkedSelected()
                            ? "shadow-[0_0_0_1.5px_var(--muted-faint),0_0_0_3px_var(--linked-ring)]"
                            : "shadow-[0_0_0_1px_var(--border-color),0_4px_12px_rgb(0_0_0/0.14)] group-hover/card:shadow-[0_0_0_1px_var(--border-strong),0_6px_18px_rgb(0_0_0/0.16)]",
                      ]}
                    >
                      <Show
                        when={card.kind === "source"}
                        fallback={
                          <Show when={node()}>
                            {(effectNode) => (
                              <>
                                <button
                                  type="button"
                                  class="flex size-full cursor-pointer flex-col border-0 bg-transparent p-0 text-left text-inherit focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-foreground"
                                  aria-label={`Select ${effectNode().step.name} on ${image()?.filename ?? "image"}`}
                                  aria-pressed={
                                    isExactSelected() ? "true" : "false"
                                  }
                                  onClick={() =>
                                    e.selectNode(card.nodeId, card.imageId)
                                  }
                                >
                                  <div
                                    class={[
                                      "flex size-full items-center justify-center overflow-hidden",
                                      render().width &&
                                      render().height &&
                                      Math.abs(
                                        render().width! / render().height! -
                                          card.width / card.height,
                                      ) > 0.02
                                        ? "bg-sunken/40"
                                        : "bg-transparent",
                                    ]}
                                  >
                                    <Show
                                      when={
                                        render().status === "ready" &&
                                        render().url
                                      }
                                      fallback={
                                        <span class="rounded-full border border-border bg-background/90 px-2.5 py-1 text-[11px] text-muted liquid:glass-pill">
                                          {render().status === "error"
                                            ? "Preview unavailable"
                                            : "Rendering…"}
                                        </span>
                                      }
                                    >
                                      <img
                                        class={[
                                          "transparency-grid block",
                                          render().width &&
                                          render().height &&
                                          Math.abs(
                                            render().width! / render().height! -
                                              card.width / card.height,
                                          ) > 0.02
                                            ? "max-h-full max-w-full object-contain"
                                            : "size-full object-fill",
                                          (card.width * zoom()) /
                                            Math.max(
                                              1,
                                              render().width ??
                                                image()?.previewWidth ??
                                                card.width,
                                            ) >=
                                            1.5 && "[image-rendering:pixelated]",
                                        ]}
                                        src={render().url}
                                        alt={`${effectNode().step.name} preview for ${image()?.filename ?? "image"}`}
                                      />
                                    </Show>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  class="absolute top-2 right-2 grid size-6.5 cursor-pointer place-items-center rounded-full border border-border bg-background/88 text-foreground-soft opacity-0 transition-[opacity,background-color,color,border-color,box-shadow] duration-150 ease-spring group-focus-within/card:opacity-100 group-hover/card:opacity-100 hover:bg-surface-hover hover:text-foreground hover:opacity-100 focus-visible:opacity-100 liquid:glass-pill"
                                  aria-label={`Remove ${effectNode().step.name} on ${image()?.filename ?? "image"}`}
                                  title={`Remove ${effectNode().step.name}`}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    e.removeStep(effectNode().id);
                                  }}
                                >
                                  <Icon name="close" size={14} />
                                </button>
                              </>
                            )}
                          </Show>
                        }
                      >
                        <Show when={image()}>
                          {(img) => (
                            <>
                              <button
                                type="button"
                                class="flex size-full cursor-pointer flex-col border-0 bg-transparent p-0 text-left text-inherit focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-foreground"
                                aria-label={`Select source ${img().filename}`}
                                aria-pressed={
                                  isExactSelected() ? "true" : "false"
                                }
                                onClick={() =>
                                  e.selectNode(ROOT_NODE_ID, img().id)
                                }
                              >
                                <div class="flex size-full items-center justify-center overflow-hidden bg-transparent">
                                  <img
                                    class={[
                                      "transparency-grid block size-full object-fill",
                                      (card.width * zoom()) /
                                        Math.max(1, img().width) >=
                                        1.5 && "[image-rendering:pixelated]",
                                    ]}
                                    src={img().url}
                                    alt={`${img().filename} source`}
                                  />
                                </div>
                              </button>
                              <button
                                type="button"
                                class="absolute top-2 right-2 grid size-6.5 cursor-pointer place-items-center rounded-full border border-border bg-background/88 text-foreground-soft opacity-0 transition-[opacity,background-color,color,border-color,box-shadow] duration-150 ease-spring group-focus-within/card:opacity-100 group-hover/card:opacity-100 hover:bg-surface-hover hover:text-foreground hover:opacity-100 focus-visible:opacity-100 liquid:glass-pill"
                                aria-label={`Remove ${img().filename}`}
                                title={`Remove ${img().filename}`}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  e.removeImage(img().id);
                                }}
                              >
                                <Icon name="close" size={14} />
                              </button>
                            </>
                          )}
                        </Show>
                      </Show>
                    </div>

                    <button
                      type="button"
                      class={[
                        floatingHandleClass,
                        "top-1/2 -right-3.5 z-[4] -translate-y-1/2 group-focus-within/card:opacity-100 group-hover/card:opacity-100 hover:opacity-100 focus-visible:opacity-100",
                        isExactSelected() && "opacity-100",
                      ]}
                      aria-label={
                        hasChildren()
                          ? `Add new branch from ${cardLabel()} on ${image()?.filename ?? "image"}`
                          : `Add effect after ${cardLabel()} on ${image()?.filename ?? "image"}`
                      }
                      title={hasChildren() ? "Add new branch" : "Add effect"}
                      onClick={(event) => {
                        e.selectNode(card.nodeId, card.imageId);
                        openBranchPicker(
                          event,
                          card.nodeId,
                          cardLabel(),
                          hasChildren(),
                        );
                      }}
                    >
                      <Icon name="plus" size={14} />
                    </button>
                  </article>
                );
              }}
            </For>
          </div>

          <TreeInspector />

          <div class="pointer-events-none absolute bottom-4 left-4 z-12 flex flex-col items-start gap-2 [&>*]:pointer-events-auto">
            <Show
              when={
                bounds() && viewportSize().width > 0 ? bounds() : undefined
              }
            >
              {(b) => (
                <CanvasMinimap
                  layout={layout()}
                  bounds={b()}
                  pan={pan()}
                  zoom={zoom()}
                  viewport={viewportSize()}
                  selectedNodeId={e.selectedNodeId()}
                  activeImageId={e.activeImage()?.id}
                  onNavigate={(worldX, worldY) => {
                    const vp = measureViewport();
                    setClampedPan({
                      x: vp.width / 2 - worldX * zoom(),
                      y: vp.height / 2 - worldY * zoom(),
                    });
                  }}
                />
              )}
            </Show>

            <div
              class="ui-island canvas-controls relative inline-flex cursor-default items-center gap-0.5 rounded-full border border-border bg-background/90 p-1 shadow-[0_8px_28px_rgb(0_0_0/0.12)] liquid:glass-panel liquid:bg-transparent"
              role="group"
              aria-label="Canvas zoom controls"
            >
              <LiquidGlassLayer radius={999} />
              <button
                type="button"
                class="relative z-10 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-0 bg-transparent px-1.5 text-[11px] text-foreground-soft tabular-nums transition-[background-color,color] duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] hover:text-foreground"
                aria-label="Zoom out"
                title="Zoom out"
                onClick={() => zoomAt(stepZoom(zoom(), -1))}
              >
                <Icon name="minus" size={14} />
              </button>
              <button
                type="button"
                class="relative z-10 inline-flex h-7 min-w-12 items-center justify-center rounded-full border-0 bg-transparent px-1.5 text-[11px] font-medium whitespace-nowrap text-foreground tabular-nums transition-[background-color,color] duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]"
                title="Reset zoom to 100%"
                onClick={resetView}
              >
                {Math.round(zoom() * 100)}%
              </button>
              <button
                type="button"
                class="relative z-10 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-0 bg-transparent px-1.5 text-[11px] text-foreground-soft tabular-nums transition-[background-color,color] duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] hover:text-foreground"
                aria-label="Zoom in"
                title="Zoom in"
                onClick={() => zoomAt(stepZoom(zoom(), 1))}
              >
                <Icon name="plus" size={14} />
              </button>
              <span class="relative z-10 mx-0.5 h-4 w-px bg-border" />
              <button
                type="button"
                class="relative z-10 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-0 bg-transparent px-1.5 text-[11px] text-foreground-soft tabular-nums transition-[background-color,color] duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] hover:text-foreground"
                aria-label="Fit canvas"
                title="Fit all trees in view"
                onClick={fitView}
              >
                <Icon name="fit" size={14} />
              </button>
            </div>
          </div>
        </Show>
      </div>

      <EffectPickerMenu controller={picker} side="right" align="start" />
    </section>
  );
}
