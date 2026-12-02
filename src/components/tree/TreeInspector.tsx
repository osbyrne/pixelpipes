import { Show, createMemo } from "solid-js";
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch";
import { definitions } from "../../effects";
import { Icon } from "../../ui/Icon";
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
    <Show when={e.selectedNodeId() !== null && (e.selectedNode() || e.activeImage())}>
      <aside
        class="ui-island tree-inspector"
        aria-label="Selected node inspector"
      >
      <div class="tree-inspector-heading">
        <span>Selected node</span>
        <span class="node-kind">
          {e.selectedNode() ? "EFFECT" : e.activeImage() ? "SOURCE" : ""}
        </span>
      </div>

      <Show
        when={e.selectedNode()}
        fallback={
          <Show
            when={e.activeImage()}
            fallback={
              <p class="inspector-empty">
                Import images onto the canvas, then hover any card edge or pipe
                to add effects and branches.
              </p>
            }
          >
            {(img) => (
              <div class="source-inspector">
                <h2>{img().filename}</h2>
                <p>
                  {img().width} × {img().height} px · Original source
                </p>
                <img src={img().url} alt={`${img().filename} source`} />
                <p class="inspector-hint">
                  Hover the right edge of any card on the canvas and click{" "}
                  <strong>+</strong> to add an effect or branch a new variation.
                </p>
                <button
                  class="inspector-button danger"
                  onClick={() => e.removeImage(img().id)}
                >
                  <Icon name="trash" size={15} /> Remove image
                </button>
              </div>
            )}
          </Show>
        }
      >
        {(node) => {
          const def = () => definitions[node().step.type];
          const presentation = () => effectPresentation[node().step.type];
          return (
            <div class="effect-inspector">
              <div class="effect-inspector-title">
                <span class={`step-icon ${node().step.type}`}>
                  <Icon name={presentation().icon} size={20} />
                </span>
                <div>
                  <h2>{node().step.name}</h2>
                  <p>{presentation().description}</p>
                </div>
              </div>

              <div class="render-state" role="status">
                <span
                  class={`status-dot ${activeRender()?.status === "ready" ? "success" : activeRender()?.status === "error" ? "error" : "pending"}`}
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
                <p class="shared-branch-note">
                  Shared ancestor of {branchCount()} branches
                </p>
              </Show>

              <label class="switch-row">
                <span>Enable effect</span>
                <Switch
                  class="switch"
                  checked={node().step.enabled}
                  onCheckedChange={(checked) =>
                    e.updateNode(node().id, { enabled: checked })
                  }
                >
                  <SwitchThumb class="switch-thumb" />
                </Switch>
              </label>

              <div class="slider-heading">
                <label for="tree-effect-value">{def().name}</label>
                <output for="tree-effect-value">
                  {def().min < 0 && node().step.value > 0 ? "+" : ""}
                  {node().step.value}
                  {def().unit ? ` ${def().unit}` : ""}
                </output>
              </div>
              <EffectSlider
                id="tree-effect-value"
                class="effect-slider"
                label={`${def().name} amount`}
                min={def().min}
                max={def().max}
                step={def().step}
                value={node().step.value}
                onEditStart={e.checkpoint}
                onEditEnd={e.endGesture}
                onChange={(value) => e.updateNode(node().id, { value })}
              />
              <p class="range-caption">
                {def().min}
                {def().unit}
                <span>
                  {def().max}
                  {def().unit}
                </span>
              </p>

              <div class="inspector-actions">
                <button
                  class="inspector-button"
                  onClick={() => e.duplicateNode(node().id)}
                >
                  <Icon name="split" size={15} /> Duplicate variation
                </button>
                <button
                  class="inspector-button"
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
                </button>
                <button
                  class="inspector-button danger"
                  onClick={() => e.removeBranch(node().id)}
                >
                  <Icon name="trash" size={15} /> Delete branch
                </button>
              </div>
            </div>
          );
        }}
      </Show>
      </aside>
    </Show>
  );
}
