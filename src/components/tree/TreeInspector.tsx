import { Show, createMemo } from "solid-js";
import {
  DEFAULT_EXPORT_CONFIG,
  definitions,
  type BlendMode,
  type CropMode,
  type ExportFormat,
  type ExportStepConfig,
  type InterpolationMode,
  type ResolutionUnit,
  type ThresholdChannel,
} from "../../effects";
import { resolveExportFilename } from "../../runtime";
import { Icon } from "../../ui/Icon";
import { Button } from "../../ui/Button";
import { GlassSwitch } from "../../ui/Switch";
import { EffectSlider } from "../../ui/EffectSlider";
import { effectPresentation } from "../../ui/effect-presentation";
import { useEditor } from "../../editor/context";
import { countBranchesThroughNode } from "../../model/recipe-tree";

const selectClass =
  "rounded-lg border border-border bg-background px-2 py-1 text-[11px] text-foreground outline-none transition-[border-color] duration-150 hover:border-border-strong focus:border-foreground liquid:glass-input";

const numberInputClass =
  "w-20 rounded-lg border border-border bg-background px-2 py-1 text-right font-mono text-[11px] text-foreground tabular-nums outline-none transition-[border-color] duration-150 hover:border-border-strong focus:border-foreground liquid:glass-input";

export function TreeInspector() {
  const e = useEditor();

  const activeRender = createMemo(() => {
    const img = e.activeImage();
    const node = e.selectedNode();
    if (!img || !node) return undefined;
    return e.getNodeRender(img, node.id);
  });

  const branchCount = createMemo(() => {
    const node = e.selectedNode();
    return node ? countBranchesThroughNode(e.document(), node.id) : 0;
  });

  const updateExportConfig = (
    nodeId: string,
    current: ExportStepConfig | undefined,
    patch: Partial<ExportStepConfig>,
  ) => {
    const base = current ?? DEFAULT_EXPORT_CONFIG;
    e.updateNode(nodeId, {
      exportConfig: {
        ...base,
        ...patch,
        metadata: {
          ...base.metadata,
          ...(patch.metadata ?? {}),
        },
      },
    });
  };

  return (
    <Show
      when={
        e.selectedNodeId() !== null && (e.selectedNode() || e.activeImage())
      }
    >
      <aside
        class="ui-island tree-inspector absolute top-4 left-4 z-12 max-h-[calc(100%-196px)] w-[276px] cursor-default overflow-x-hidden overflow-y-auto rounded-[20px] border border-border bg-background p-4.5 shadow-[0_12px_36px_-8px_rgb(0_0_0/0.16)] max-[900px]:top-auto max-[900px]:bottom-16 max-[900px]:left-3 max-[900px]:max-h-[44vh] max-[900px]:w-[min(290px,calc(100%-24px))] liquid:glass-float"
        aria-label="Selected node inspector"
      >
        <div class="mb-5 flex items-center justify-between text-[12px] font-medium text-foreground-soft">
          <span>Selected node</span>
          <span class="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] tracking-[0.06em] text-muted liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
            {e.selectedNode()?.step.type === "export"
              ? "EXPORT"
              : e.selectedNode()
                ? "EFFECT"
                : e.activeImage()
                  ? "SOURCE"
                  : ""}
          </span>
        </div>

        <Show
          when={e.selectedNode()}
          fallback={
            <Show
              when={e.activeImage()}
              fallback={
                <p class="text-[12px] leading-relaxed text-muted">
                  Import images onto the canvas, then hover any card edge or
                  pipe to add effects and branches.
                </p>
              }
            >
              {(img) => (
                <div class="min-w-0">
                  <h2 class="m-0 font-sans text-[17px] font-medium text-foreground [overflow-wrap:anywhere]">
                    {img().filename}
                  </h2>
                  <p class="mt-1.5 mb-0 text-[11px] leading-normal text-muted">
                    {img().width} × {img().height} px · Original source
                  </p>
                  <div class="my-4 flex max-h-[170px] w-full items-center justify-center bg-sunken">
                    <img
                      class="transparency-grid block max-h-[170px] max-w-full object-contain"
                      src={img().url}
                      alt={`${img().filename} source`}
                    />
                  </div>
                  <p class="mt-3.5 mb-4.5 text-[11px] leading-relaxed text-muted">
                    Hover the right edge of any card on the canvas and click{" "}
                    <strong class="text-foreground">+</strong> to add an effect
                    or branch a new variation.
                  </p>
                  <Button
                    variant="danger-soft"
                    size="md"
                    class="w-full"
                    onClick={() => e.removeImage(img().id)}
                  >
                    <Icon name="trash" size={15} /> Remove image
                  </Button>
                </div>
              )}
            </Show>
          }
        >
          {(node) => {
            const def = () => definitions[node().step.type];
            const presentation = () => effectPresentation[node().step.type];
            const exportCfg = () =>
              node().step.exportConfig ?? DEFAULT_EXPORT_CONFIG;
            const resolvedFilename = () => {
              const img = e.activeImage();
              const render = activeRender();
              return resolveExportFilename(exportCfg(), {
                sourceFilename: img?.filename ?? "image.png",
                pipelineName: e.document().name,
                width: render?.logicalWidth ?? img?.width,
                height: render?.logicalHeight ?? img?.height,
              });
            };
            const computedHeight = () => {
              const step = node().step;
              if (step.lockAspect === false && step.targetHeight) {
                return step.targetHeight;
              }
              const img = e.activeImage();
              if (!img || img.width <= 0) return step.value;
              return Math.max(1, Math.round((img.height * step.value) / img.width));
            };

            return (
              <div class="min-w-0">
                <div class="flex items-start gap-3">
                  <span class="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                    <Icon name={presentation().icon} size={20} />
                  </span>
                  <div class="min-w-0">
                    <h2 class="m-0 font-sans text-[17px] font-medium text-foreground [overflow-wrap:anywhere]">
                      {node().step.name}
                    </h2>
                    <p class="mt-1 mb-0 text-[11px] leading-normal text-muted">
                      {presentation().description}
                    </p>
                  </div>
                </div>

                <div
                  class="mt-4.5 mb-2 flex items-center gap-2 text-[11px] text-foreground-soft"
                  role="status"
                >
                  <span
                    class={[
                      "size-[7px] shrink-0 rounded-full",
                      activeRender()?.status === "ready"
                        ? "bg-foreground"
                        : activeRender()?.status === "error"
                          ? "bg-transparent shadow-[inset_0_0_0_1.5px_var(--foreground)]"
                          : "bg-muted-faint",
                    ]}
                  />
                  {!e.activeImage()
                    ? "No image loaded"
                    : activeRender()?.status === "ready"
                      ? `Synced across ${e.images().length} ${e.images().length === 1 ? "image" : "images"}`
                      : activeRender()?.status === "error"
                        ? activeRender()?.errorMessage
                        : "Rendering preview…"}
                </div>

                <Show
                  when={
                    activeRender()?.logicalWidth &&
                    activeRender()?.logicalHeight
                  }
                >
                  <p class="mt-0 mb-3.5 text-[10px] text-muted tabular-nums">
                    Output: {activeRender()!.logicalWidth} ×{" "}
                    {activeRender()!.logicalHeight} px
                    {activeRender()?.resolutionDpi
                      ? ` · ${Math.round(activeRender()!.resolutionDpi!)} ppi`
                      : ""}
                  </p>
                </Show>

                <Show when={branchCount() > 1}>
                  <p class="mt-0 mb-3.5 rounded-xl border border-border bg-surface px-2.5 py-2 text-[11px] text-foreground-soft liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                    Shared ancestor of {branchCount()} branches
                  </p>
                </Show>

                <label class="flex items-center justify-between border-y border-border-subtle py-3 text-[12px] text-foreground-soft">
                  <span>
                    {node().step.type === "export"
                      ? "Enable export step"
                      : "Enable effect"}
                  </span>
                  <GlassSwitch
                    checked={node().step.enabled}
                    onCheckedChange={(checked) =>
                      e.updateNode(node().id, { enabled: checked })
                    }
                  />
                </label>

                {/* Color to Alpha: Target color */}
                <Show when={node().step.type === "color_to_alpha"}>
                  <div class="flex items-center justify-between border-b border-border-subtle py-3 text-[12px] text-foreground-soft">
                    <label for="tree-target-color">Target color</label>
                    <span class="inline-flex items-center gap-2">
                      <output
                        for="tree-target-color"
                        class="font-mono text-[11px] text-foreground"
                      >
                        {(node().step.color ?? "#ffffff").toUpperCase()}
                      </output>
                      <input
                        id="tree-target-color"
                        type="color"
                        class="h-[22px] w-7 cursor-pointer rounded-md border border-border-strong bg-surface-raised p-0.5"
                        value={node().step.color ?? "#ffffff"}
                        onInput={(event) =>
                          e.updateNode(node().id, {
                            color: event.currentTarget.value,
                          })
                        }
                      />
                    </span>
                  </div>
                </Show>

                {/* Threshold: Channel selector */}
                <Show when={node().step.type === "threshold"}>
                  <div class="flex items-center justify-between border-b border-border-subtle py-3 text-[12px] text-foreground-soft">
                    <label for="tree-threshold-channel">Channel</label>
                    <select
                      id="tree-threshold-channel"
                      aria-label="Threshold channel"
                      class={selectClass}
                      value={node().step.channel ?? "luma"}
                      onChange={(event) =>
                        e.updateNode(node().id, {
                          channel: event.currentTarget
                            .value as ThresholdChannel,
                        })
                      }
                    >
                      <option value="luma">Luminance</option>
                      <option value="value">Value (RGB)</option>
                      <option value="red">Red</option>
                      <option value="green">Green</option>
                      <option value="blue">Blue</option>
                      <option value="alpha">Alpha</option>
                    </select>
                  </div>
                </Show>

                {/* Crop to Content: Mode selector */}
                <Show when={node().step.type === "crop_to_content"}>
                  <div class="flex items-center justify-between border-b border-border-subtle py-3 text-[12px] text-foreground-soft">
                    <label for="tree-crop-mode">Trim mode</label>
                    <select
                      id="tree-crop-mode"
                      aria-label="Trim mode"
                      class={selectClass}
                      value={node().step.cropMode ?? "auto"}
                      onChange={(event) =>
                        e.updateNode(node().id, {
                          cropMode: event.currentTarget.value as CropMode,
                        })
                      }
                    >
                      <option value="auto">Auto (GIMP)</option>
                      <option value="alpha">Transparent edges</option>
                      <option value="color">Border color</option>
                    </select>
                  </div>
                </Show>

                {/* Brightness-Contrast: Brightness slider above Contrast */}
                <Show when={node().step.type === "brightness_contrast"}>
                  <div class="mt-4 flex justify-between">
                    <label
                      for="tree-bc-brightness"
                      class="text-[11px] text-foreground-soft"
                    >
                      Brightness
                    </label>
                    <output
                      for="tree-bc-brightness"
                      class="text-[12px] text-foreground tabular-nums"
                    >
                      {(node().step.brightness ?? 0) > 0 ? "+" : ""}
                      {node().step.brightness ?? 0}
                    </output>
                  </div>
                  <EffectSlider
                    id="tree-bc-brightness"
                    label="Brightness"
                    min={-127}
                    max={127}
                    step={1}
                    value={node().step.brightness ?? 0}
                    onEditStart={e.checkpoint}
                    onEditEnd={e.endGesture}
                    onChange={(brightness) =>
                      e.updateNode(node().id, { brightness })
                    }
                  />
                  <p class="m-0 flex justify-between text-[10px] text-muted tabular-nums">
                    -127<span>127</span>
                  </p>
                </Show>

                {/* Scale Image custom controls */}
                <Show when={node().step.type === "scale_image"}>
                  <div class="mt-4 space-y-3">
                    <div class="flex items-center justify-between gap-2 text-[12px] text-foreground-soft">
                      <label for="tree-scale-width">Width (px)</label>
                      <input
                        id="tree-scale-width"
                        aria-label="Scale width"
                        type="number"
                        min={1}
                        max={16000}
                        step={1}
                        class={numberInputClass}
                        value={node().step.value}
                        onInput={(event) => {
                          const raw = Number(event.currentTarget.value);
                          if (Number.isFinite(raw) && raw >= 1 && raw <= 16000) {
                            e.updateNode(node().id, { value: Math.round(raw) });
                          }
                        }}
                      />
                    </div>
                    <div class="flex items-center justify-between gap-2 text-[12px] text-foreground-soft">
                      <label for="tree-scale-height">Height (px)</label>
                      <input
                        id="tree-scale-height"
                        aria-label="Scale height"
                        type="number"
                        min={1}
                        max={16000}
                        step={1}
                        disabled={node().step.lockAspect !== false}
                        class={`${numberInputClass} disabled:opacity-60`}
                        value={computedHeight()}
                        onInput={(event) => {
                          const raw = Number(event.currentTarget.value);
                          if (Number.isFinite(raw) && raw >= 1 && raw <= 16000) {
                            e.updateNode(node().id, {
                              targetHeight: Math.round(raw),
                            });
                          }
                        }}
                      />
                    </div>
                    <label class="flex items-center justify-between text-[12px] text-foreground-soft">
                      <span>Lock aspect ratio</span>
                      <GlassSwitch
                        checked={node().step.lockAspect !== false}
                        aria-label="Lock aspect ratio"
                        onCheckedChange={(locked) =>
                          e.updateNode(node().id, {
                            lockAspect: locked,
                            ...(!locked && { targetHeight: computedHeight() }),
                          })
                        }
                      />
                    </label>
                    <div class="border-t border-border-subtle pt-3 space-y-2.5">
                      <div class="flex items-center justify-between gap-2 text-[12px] text-foreground-soft">
                        <label for="tree-scale-res">Resolution</label>
                        <div class="flex items-center gap-1.5">
                          <input
                            id="tree-scale-res"
                            aria-label="Resolution"
                            type="number"
                            min={1}
                            max={10000}
                            step={1}
                            class="w-16 rounded-lg border border-border bg-background px-2 py-1 text-right font-mono text-[11px] text-foreground tabular-nums outline-none focus:border-foreground liquid:glass-input"
                            value={node().step.resolution ?? 250}
                            onInput={(event) => {
                              const raw = Number(event.currentTarget.value);
                              if (
                                Number.isFinite(raw) &&
                                raw >= 1 &&
                                raw <= 10000
                              ) {
                                e.updateNode(node().id, { resolution: raw });
                              }
                            }}
                          />
                          <select
                            aria-label="Resolution unit"
                            class={selectClass}
                            value={node().step.resolutionUnit ?? "ppi"}
                            onChange={(event) =>
                              e.updateNode(node().id, {
                                resolutionUnit: event.currentTarget
                                  .value as ResolutionUnit,
                              })
                            }
                          >
                            <option value="ppi">px/in</option>
                            <option value="ppmm">px/mm</option>
                          </select>
                        </div>
                      </div>
                      <label class="flex items-center justify-between text-[12px] text-foreground-soft">
                        <span>Lock X/Y resolution</span>
                        <GlassSwitch
                          checked={node().step.lockResolution !== false}
                          aria-label="Lock resolution"
                          onCheckedChange={(locked) =>
                            e.updateNode(node().id, { lockResolution: locked })
                          }
                        />
                      </label>
                    </div>
                    <div class="flex items-center justify-between border-t border-border-subtle pt-3 text-[12px] text-foreground-soft">
                      <label for="tree-scale-interp">Interpolation</label>
                      <select
                        id="tree-scale-interp"
                        aria-label="Interpolation"
                        class={selectClass}
                        value={node().step.interpolation ?? "cubic"}
                        onChange={(event) =>
                          e.updateNode(node().id, {
                            interpolation: event.currentTarget
                              .value as InterpolationMode,
                          })
                        }
                      >
                        <option value="cubic">Cubic</option>
                        <option value="linear">Linear</option>
                        <option value="lanczos">Lanczos</option>
                        <option value="none">None (Nearest)</option>
                      </select>
                    </div>
                  </div>
                </Show>

                {/* Primary slider for standard effects (hidden for scale_image and export) */}
                <Show
                  when={
                    node().step.type !== "export" &&
                    node().step.type !== "scale_image"
                  }
                >
                  <div class="mt-5 flex justify-between">
                    <label
                      for="tree-effect-value"
                      class="text-[11px] text-foreground-soft"
                    >
                      {node().step.type === "color_to_alpha"
                        ? "Color threshold"
                        : node().step.type === "brightness_contrast"
                          ? "Contrast"
                          : node().step.type === "threshold"
                            ? "Low threshold"
                            : node().step.type === "crop_to_content"
                              ? "Padding"
                              : def().name}
                    </label>
                    <output
                      for="tree-effect-value"
                      class="text-[12px] text-foreground tabular-nums"
                    >
                      {def().min < 0 && node().step.value > 0 ? "+" : ""}
                      {node().step.value}
                      {def().unit ? ` ${def().unit}` : ""}
                    </output>
                  </div>
                  <EffectSlider
                    id="tree-effect-value"
                    label={
                      node().step.type === "color_to_alpha"
                        ? "Color threshold"
                        : `${def().name} amount`
                    }
                    min={def().min}
                    max={def().max}
                    step={def().step}
                    value={node().step.value}
                    onEditStart={e.checkpoint}
                    onEditEnd={e.endGesture}
                    onChange={(value) => e.updateNode(node().id, { value })}
                  />
                  <p class="m-0 flex justify-between text-[10px] text-muted tabular-nums">
                    {def().min}
                    {def().unit}
                    <span>
                      {def().max}
                      {def().unit}
                    </span>
                  </p>
                </Show>

                {/* Threshold: High threshold slider */}
                <Show when={node().step.type === "threshold"}>
                  <div class="mt-5 flex justify-between">
                    <label
                      for="tree-threshold-high"
                      class="text-[11px] text-foreground-soft"
                    >
                      High threshold
                    </label>
                    <output
                      for="tree-threshold-high"
                      class="text-[12px] text-foreground tabular-nums"
                    >
                      {node().step.thresholdHigh ?? 255}
                    </output>
                  </div>
                  <EffectSlider
                    id="tree-threshold-high"
                    label="High threshold"
                    min={0}
                    max={255}
                    step={1}
                    value={node().step.thresholdHigh ?? 255}
                    onEditStart={e.checkpoint}
                    onEditEnd={e.endGesture}
                    onChange={(thresholdHigh) =>
                      e.updateNode(node().id, { thresholdHigh })
                    }
                  />
                  <p class="m-0 flex justify-between text-[10px] text-muted tabular-nums">
                    0<span>255</span>
                  </p>
                </Show>

                {/* Color to Alpha: Alpha threshold + Blend mode + Opacity */}
                <Show when={node().step.type === "color_to_alpha"}>
                  <div class="mt-5 flex justify-between">
                    <label
                      for="tree-alpha-threshold"
                      class="text-[11px] text-foreground-soft"
                    >
                      Alpha threshold
                    </label>
                    <output
                      for="tree-alpha-threshold"
                      class="text-[12px] text-foreground tabular-nums"
                    >
                      {node().step.alphaThreshold ?? 100} %
                    </output>
                  </div>
                  <EffectSlider
                    id="tree-alpha-threshold"
                    label="Alpha threshold"
                    min={0}
                    max={100}
                    step={1}
                    value={node().step.alphaThreshold ?? 100}
                    onEditStart={e.checkpoint}
                    onEditEnd={e.endGesture}
                    onChange={(alphaThreshold) =>
                      e.updateNode(node().id, { alphaThreshold })
                    }
                  />
                  <p class="m-0 flex justify-between text-[10px] text-muted tabular-nums">
                    0%<span>100%</span>
                  </p>

                  <div class="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-[12px] text-foreground-soft">
                    <label for="tree-c2a-blend">Blend mode</label>
                    <select
                      id="tree-c2a-blend"
                      aria-label="Blend mode"
                      class={selectClass}
                      value={node().step.blendMode ?? "replace"}
                      onChange={(event) =>
                        e.updateNode(node().id, {
                          blendMode: event.currentTarget.value as BlendMode,
                        })
                      }
                    >
                      <option value="replace">Replace</option>
                      <option value="normal">Normal</option>
                    </select>
                  </div>

                  <div class="mt-4 flex justify-between">
                    <label
                      for="tree-c2a-opacity"
                      class="text-[11px] text-foreground-soft"
                    >
                      Opacity
                    </label>
                    <output
                      for="tree-c2a-opacity"
                      class="text-[12px] text-foreground tabular-nums"
                    >
                      {node().step.opacity ?? 100} %
                    </output>
                  </div>
                  <EffectSlider
                    id="tree-c2a-opacity"
                    label="Opacity"
                    min={0}
                    max={100}
                    step={1}
                    value={node().step.opacity ?? 100}
                    onEditStart={e.checkpoint}
                    onEditEnd={e.endGesture}
                    onChange={(opacity) => e.updateNode(node().id, { opacity })}
                  />
                  <p class="m-0 flex justify-between text-[10px] text-muted tabular-nums">
                    0%<span>100%</span>
                  </p>
                </Show>

                {/* Export Step full configuration */}
                <Show when={node().step.type === "export"}>
                  <div class="mt-4 space-y-3.5">
                    <div class="space-y-1.5">
                      <label
                        for="tree-export-filename"
                        class="block text-[11px] font-medium text-foreground-soft"
                      >
                        Filename pattern
                      </label>
                      <input
                        id="tree-export-filename"
                        aria-label="Filename pattern"
                        type="text"
                        class="w-full rounded-xl border border-border bg-background px-2.5 py-2 font-mono text-[11px] text-foreground outline-none transition-[border-color] duration-150 focus:border-foreground liquid:glass-input"
                        placeholder="{file-name} black.png"
                        value={exportCfg().filenameTemplate}
                        onInput={(event) =>
                          updateExportConfig(node().id, node().step.exportConfig, {
                            filenameTemplate: event.currentTarget.value,
                          })
                        }
                      />
                      <p class="m-0 text-[10px] leading-relaxed text-muted">
                        Output:{" "}
                        <span class="font-mono text-foreground-soft">
                          {resolvedFilename()}
                        </span>
                      </p>
                      <p class="m-0 text-[9px] text-muted">
                        Tokens: {"{file-name}"}, {"{pipeline}"}, {"{width}"},{" "}
                        {"{height}"}
                      </p>
                    </div>

                    <div class="flex items-center justify-between border-t border-border-subtle pt-3 text-[12px] text-foreground-soft">
                      <label for="tree-export-format">Format</label>
                      <select
                        id="tree-export-format"
                        aria-label="Export format"
                        class={selectClass}
                        value={exportCfg().format}
                        onChange={(event) =>
                          updateExportConfig(node().id, node().step.exportConfig, {
                            format: event.currentTarget.value as ExportFormat,
                          })
                        }
                      >
                        <option value="image/png">PNG</option>
                        <option value="image/jpeg">JPEG</option>
                        <option value="image/webp">WebP</option>
                      </select>
                    </div>

                    <Show
                      when={exportCfg().format === "image/png"}
                      fallback={
                        <div>
                          <div class="flex justify-between">
                            <label
                              for="tree-export-quality"
                              class="text-[11px] text-foreground-soft"
                            >
                              Quality
                            </label>
                            <output
                              for="tree-export-quality"
                              class="text-[12px] text-foreground tabular-nums"
                            >
                              {exportCfg().quality}%
                            </output>
                          </div>
                          <EffectSlider
                            id="tree-export-quality"
                            label="Export quality"
                            min={1}
                            max={100}
                            step={1}
                            value={exportCfg().quality}
                            onEditStart={e.checkpoint}
                            onEditEnd={e.endGesture}
                            onChange={(quality) =>
                              updateExportConfig(
                                node().id,
                                node().step.exportConfig,
                                { quality },
                              )
                            }
                          />
                          <p class="m-0 flex justify-between text-[10px] text-muted tabular-nums">
                            1%<span>100%</span>
                          </p>
                        </div>
                      }
                    >
                      <div>
                        <div class="flex justify-between">
                          <label
                            for="tree-export-compression"
                            class="text-[11px] text-foreground-soft"
                          >
                            Compression level
                          </label>
                          <output
                            for="tree-export-compression"
                            class="text-[12px] text-foreground tabular-nums"
                          >
                            {exportCfg().compressionLevel}
                            {exportCfg().compressionLevel === 0 ? " (None)" : ""}
                          </output>
                        </div>
                        <EffectSlider
                          id="tree-export-compression"
                          label="PNG compression level"
                          min={0}
                          max={9}
                          step={1}
                          value={exportCfg().compressionLevel}
                          onEditStart={e.checkpoint}
                          onEditEnd={e.endGesture}
                          onChange={(compressionLevel) =>
                            updateExportConfig(
                              node().id,
                              node().step.exportConfig,
                              { compressionLevel },
                            )
                          }
                        />
                        <p class="m-0 flex justify-between text-[10px] text-muted tabular-nums">
                          0 (Fastest)<span>9 (Smallest)</span>
                        </p>
                      </div>

                      <label class="flex items-center justify-between text-[12px] text-foreground-soft">
                        <span>PNG transparency</span>
                        <GlassSwitch
                          checked={exportCfg().pngTransparency}
                          aria-label="PNG transparency"
                          onCheckedChange={(pngTransparency) =>
                            updateExportConfig(
                              node().id,
                              node().step.exportConfig,
                              { pngTransparency },
                            )
                          }
                        />
                      </label>
                    </Show>

                    <Show
                      when={
                        exportCfg().format === "image/jpeg" ||
                        (exportCfg().format === "image/png" &&
                          !exportCfg().pngTransparency)
                      }
                    >
                      <div class="flex items-center justify-between text-[12px] text-foreground-soft">
                        <label for="tree-export-bg">Background fill</label>
                        <span class="inline-flex items-center gap-2">
                          <output
                            for="tree-export-bg"
                            class="font-mono text-[11px] text-foreground"
                          >
                            {exportCfg().backgroundColor.toUpperCase()}
                          </output>
                          <input
                            id="tree-export-bg"
                            type="color"
                            aria-label="Background fill"
                            class="h-[22px] w-7 cursor-pointer rounded-md border border-border-strong bg-surface-raised p-0.5"
                            value={exportCfg().backgroundColor}
                            onInput={(event) =>
                              updateExportConfig(
                                node().id,
                                node().step.exportConfig,
                                { backgroundColor: event.currentTarget.value },
                              )
                            }
                          />
                        </span>
                      </div>
                    </Show>

                    <div class="space-y-2 border-t border-border-subtle pt-3">
                      <div class="text-[10px] font-semibold tracking-[0.08em] text-muted uppercase">
                        Metadata
                      </div>
                      <label class="flex items-center justify-between text-[11px] text-foreground-soft">
                        <span>Keep resolution (DPI)</span>
                        <GlassSwitch
                          checked={exportCfg().metadata.keepResolution}
                          aria-label="Keep resolution metadata"
                          onCheckedChange={(keepResolution) =>
                            updateExportConfig(
                              node().id,
                              node().step.exportConfig,
                              {
                                metadata: {
                                  ...exportCfg().metadata,
                                  keepResolution,
                                },
                              },
                            )
                          }
                        />
                      </label>
                      <label class="flex items-center justify-between text-[11px] text-foreground-soft">
                        <span>Keep color profile</span>
                        <GlassSwitch
                          checked={exportCfg().metadata.keepColorProfile}
                          aria-label="Keep color profile metadata"
                          onCheckedChange={(keepColorProfile) =>
                            updateExportConfig(
                              node().id,
                              node().step.exportConfig,
                              {
                                metadata: {
                                  ...exportCfg().metadata,
                                  keepColorProfile,
                                },
                              },
                            )
                          }
                        />
                      </label>
                      <label class="flex items-center justify-between text-[11px] text-foreground-soft">
                        <span>Keep software tag</span>
                        <GlassSwitch
                          checked={exportCfg().metadata.keepSoftware}
                          aria-label="Keep software metadata"
                          onCheckedChange={(keepSoftware) =>
                            updateExportConfig(
                              node().id,
                              node().step.exportConfig,
                              {
                                metadata: {
                                  ...exportCfg().metadata,
                                  keepSoftware,
                                },
                              },
                            )
                          }
                        />
                      </label>
                      <label class="flex items-center justify-between text-[11px] text-foreground-soft">
                        <span>Keep EXIF metadata</span>
                        <GlassSwitch
                          checked={exportCfg().metadata.keepExif}
                          aria-label="Keep EXIF metadata"
                          onCheckedChange={(keepExif) =>
                            updateExportConfig(
                              node().id,
                              node().step.exportConfig,
                              {
                                metadata: {
                                  ...exportCfg().metadata,
                                  keepExif,
                                },
                              },
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                </Show>

                <div class="mt-5.5 flex flex-col gap-2 border-t border-border-subtle pt-3.5">
                  <Button
                    variant="secondary"
                    size="md"
                    class="w-full"
                    onClick={() => e.duplicateNode(node().id)}
                  >
                    <Icon name="split" size={15} /> Duplicate variation
                  </Button>
                  <Button
                    variant={
                      node().step.type === "export" ? "primary" : "secondary"
                    }
                    size="md"
                    class="w-full"
                    disabled={!e.activeImage() || e.exporting()}
                    onClick={() =>
                      void e.exportImage({
                        nodeId: node().id,
                        ...(node().step.type !== "export" && {
                          format: "image/png",
                        }),
                        closeModal: false,
                      })
                    }
                  >
                    <Icon name="download" size={15} />
                    {e.exporting() ? "Exporting…" : "Export selected"}
                  </Button>
                  <Show
                    when={
                      node().step.type === "export" && e.images().length > 1
                    }
                  >
                    <Button
                      variant="secondary"
                      size="md"
                      class="w-full"
                      disabled={e.exporting()}
                      onClick={() => void e.exportAllImages(node().id)}
                    >
                      <Icon name="download" size={15} />
                      Export all {e.images().length} images
                    </Button>
                  </Show>
                  <Button
                    variant="danger-soft"
                    size="md"
                    class="w-full"
                    onClick={() => e.removeBranch(node().id)}
                  >
                    <Icon name="trash" size={15} /> Delete branch
                  </Button>
                </div>
              </div>
            );
          }}
        </Show>
      </aside>
    </Show>
  );
}
