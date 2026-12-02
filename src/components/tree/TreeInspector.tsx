import { Show, createMemo } from "solid-js";
import { definitions } from "../../effects";
import { Icon } from "../../ui/Icon";
import { Button } from "../../ui/Button";
import { GlassSwitch } from "../../ui/Switch";
import { EffectSlider } from "../../ui/EffectSlider";
import { effectPresentation } from "../../ui/effect-presentation";
import { useEditor } from "../../editor/context";
import { countBranchesThroughNode } from "../../model/recipe-tree";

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
            {e.selectedNode() ? "EFFECT" : e.activeImage() ? "SOURCE" : ""}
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
                  <img
                    class="my-4 block max-h-[170px] w-full rounded-xl bg-sunken object-contain"
                    src={img().url}
                    alt={`${img().filename} source`}
                  />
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
                  class="mt-4.5 mb-3.5 flex items-center gap-2 text-[11px] text-foreground-soft"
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

                <Show when={branchCount() > 1}>
                  <p class="mt-0 mb-3.5 rounded-xl border border-border bg-surface px-2.5 py-2 text-[11px] text-foreground-soft liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                    Shared ancestor of {branchCount()} branches
                  </p>
                </Show>

                <label class="flex items-center justify-between border-y border-border-subtle py-3 text-[12px] text-foreground-soft">
                  <span>Enable effect</span>
                  <GlassSwitch
                    checked={node().step.enabled}
                    onCheckedChange={(checked) =>
                      e.updateNode(node().id, { enabled: checked })
                    }
                  />
                </label>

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

                <div class="mt-5 flex justify-between">
                  <label
                    for="tree-effect-value"
                    class="text-[11px] text-foreground-soft"
                  >
                    {node().step.type === "color_to_alpha"
                      ? "Color threshold"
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
                    variant="secondary"
                    size="md"
                    class="w-full"
                    disabled={!e.activeImage() || e.exporting()}
                    onClick={() =>
                      void e.exportImage({
                        nodeId: node().id,
                        format: "image/png",
                        closeModal: false,
                      })
                    }
                  >
                    <Icon name="download" size={15} />
                    {e.exporting() ? "Exporting…" : "Export selected"}
                  </Button>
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
