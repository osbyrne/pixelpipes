import { For, Show, createMemo, createSignal } from "solid-js";
import { Icon } from "../ui/Icon";
import { useEditor } from "../editor/context";
import {
  ROOT_NODE_ID,
  formatStepValue,
  getChildren,
} from "../model/recipe-tree";
import { layoutForest, type TreeConnector } from "../model/tree-layout";
import {
  EffectPickerMenu,
  createEffectPickerController,
} from "./EffectPickerPopover";
import { TreeInspector } from "./tree/TreeInspector";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.5;
const DEFAULT_PAN = { x: 320, y: 92 };
const clampZoom = (value: number) =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));

export function TreeWorkspace() {
  const e = useEditor();
  const [pan, setPan] = createSignal({ ...DEFAULT_PAN });
  const [zoom, setZoom] = createSignal(1);
  const [panning, setPanning] = createSignal(false);
  const [hoveredEdgeKey, setHoveredEdgeKey] = createSignal<string | null>(null);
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
  const layout = createMemo(() =>
    layoutForest(
      e.document(),
      e.images().map((image) => image.id),
    ),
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
    setPan({
      x: anchorX - (anchorX - currentPan.x) * ratio,
      y: anchorY - (anchorY - currentPan.y) * ratio,
    });
    setZoom(nextZoom);
  };

  const resetView = () => {
    setZoom(1);
    setPan({ ...DEFAULT_PAN });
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
    setPan({
      x: leftInset + Math.max(0, (usableW - forest.width * fitZoom) / 2),
      y: topInset + Math.max(0, (usableH - forest.height * fitZoom) / 2),
    });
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
    setPan({
      x: dragOrigin.panX + dx,
      y: dragOrigin.panY + dy,
    });
  };

  const endPan = (event: PointerEvent, allowDeselect = false) => {
    if (!dragOrigin) return;
    const shouldDeselect = allowDeselect && !dragOrigin.moved && event.button === 0;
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
      setPan((prev) => ({
        x: prev.x - event.deltaX,
        y: prev.y - event.deltaY,
      }));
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
        onBrowseAll: () => e.openAddDialog(nodeId),
      },
    });
  };

  const gridSize = () => Math.max(10, 22 * zoom());

  return (
    <section class="tree-view" aria-label="Image effect tree">
      <div
        ref={(el) => (viewportEl = el)}
        class={`tree-canvas-viewport ${panning() ? "is-panning" : ""}`}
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
            <div class="tree-empty">
              <span class="tree-empty-icon">
                <Icon name="layers" size={28} />
              </span>
              <h1>One effect tree across every image.</h1>
              <p>
                Import images onto the canvas, then hover any image or pipe to
                insert effects or spawn new branches.
              </p>
              <button
                class="add-images-button primary-action"
                onClick={e.openImport}
              >
                <Icon name="plus" size={16} /> Import images
              </button>
            </div>
          }
        >
          <div
            class="tree-canvas-world"
            data-zoom={zoom().toFixed(2)}
            data-pan-x={Math.round(pan().x)}
            data-pan-y={Math.round(pan().y)}
            style={{
              width: `${layout().width}px`,
              height: `${layout().height}px`,
              transform: `translate(${pan().x}px, ${pan().y}px) scale(${zoom()})`,
            }}
          >
            <svg
              class="tree-connectors"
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
                    <g
                      class={`tree-connector-group ${highlighted() ? "is-hovered" : ""}`}
                    >
                      <path class="tree-connector-stroke" d={d()} />
                      <path
                        class="tree-connector-hit"
                        d={d()}
                        onPointerEnter={() => setHoveredEdgeKey(line.key)}
                        onPointerLeave={() =>
                          setHoveredEdgeKey((prev) =>
                            prev === line.key ? null : prev,
                          )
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
                    class={`pipe-insert-btn ${visible() ? "is-visible" : ""}`}
                    style={{ left: `${midX()}px`, top: `${midY()}px` }}
                    aria-label={`Insert effect before ${childName()} on ${imageName()}`}
                    title={`Insert effect before ${childName()}`}
                    onPointerEnter={() => setHoveredEdgeKey(line.key)}
                    onPointerLeave={() =>
                      setHoveredEdgeKey((prev) =>
                        prev === line.key ? null : prev,
                      )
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
                    ? image()?.filename ?? "source"
                    : node()?.step.name ?? "effect";

                return (
                  <article
                    data-image-id={card.imageId}
                    data-node-id={card.nodeId}
                    class={`tree-node-card ${card.kind} ${isExactSelected() ? "selected" : ""} ${isLinkedSelected() ? "linked-selected" : ""}`}
                    style={{
                      left: `${card.x}px`,
                      top: `${card.y}px`,
                    }}
                  >
                    <div class="tree-node-inner">
                      <Show
                        when={card.kind === "source"}
                        fallback={
                          <Show when={node()}>
                            {(effectNode) => (
                              <>
                                <button
                                  class="tree-node-select"
                                  aria-label={`Select ${effectNode().step.name} on ${image()?.filename ?? "image"}`}
                                  aria-pressed={
                                    isExactSelected() ? "true" : "false"
                                  }
                                  onClick={() =>
                                    e.selectNode(card.nodeId, card.imageId)
                                  }
                                >
                                  <div class="tree-thumbnail">
                                    <Show
                                      when={
                                        render().status === "ready" &&
                                        render().url
                                      }
                                      fallback={
                                        <span class="thumbnail-status">
                                          {render().status === "error"
                                            ? "Preview unavailable"
                                            : "Rendering…"}
                                        </span>
                                      }
                                    >
                                      <img
                                        src={render().url}
                                        alt={`${effectNode().step.name} preview for ${image()?.filename ?? "image"}`}
                                      />
                                    </Show>
                                  </div>
                                  <div class="tree-card-copy">
                                    <strong>{effectNode().step.name}</strong>
                                    <span>
                                      {formatStepValue(effectNode().step)}
                                    </span>
                                    <small>
                                      {render().status === "ready"
                                        ? "Preview ready"
                                        : render().status === "error"
                                          ? "Preview error"
                                          : "Rendering preview"}
                                    </small>
                                  </div>
                                </button>
                                <button
                                  class="tree-node-remove"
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
                                class="tree-node-select"
                                aria-label={`Select source ${img().filename}`}
                                aria-pressed={
                                  isExactSelected() ? "true" : "false"
                                }
                                onClick={() =>
                                  e.selectNode(ROOT_NODE_ID, img().id)
                                }
                              >
                                <div class="tree-thumbnail">
                                  <img
                                    src={img().url}
                                    alt={`${img().filename} source`}
                                  />
                                </div>
                                <div class="tree-card-copy">
                                  <strong>{img().filename}</strong>
                                  <span>Original image</span>
                                  <small>
                                    {img().width} × {img().height}
                                  </small>
                                </div>
                              </button>
                              <button
                                class="tree-node-remove"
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
                      class="node-branch-btn"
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

          <div
            class="ui-island canvas-controls"
            role="group"
            aria-label="Canvas zoom controls"
          >
            <button
              aria-label="Zoom out"
              title="Zoom out"
              onClick={() => zoomAt(zoom() - 0.15)}
            >
              <Icon name="minus" size={14} />
            </button>
            <button
              class="canvas-zoom-readout"
              title="Reset zoom to 100%"
              onClick={resetView}
            >
              {Math.round(zoom() * 100)}%
            </button>
            <button
              aria-label="Zoom in"
              title="Zoom in"
              onClick={() => zoomAt(zoom() + 0.15)}
            >
              <Icon name="plus" size={14} />
            </button>
            <span class="canvas-controls-divider" />
            <button
              aria-label="Fit canvas"
              title="Fit all trees in view"
              onClick={fitView}
            >
              <Icon name="fit" size={14} />
            </button>
          </div>
        </Show>
      </div>

      <EffectPickerMenu controller={picker} side="right" align="start" />
    </section>
  );
}
