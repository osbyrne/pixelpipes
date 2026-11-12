import { For, Show } from "solid-js";
import { useEditor } from "../../editor/context";
import { Icon } from "@pixel/ui/Icon";
import { EffectControl } from "./EffectControl";
import { OriginalImageCell } from "./OriginalImageCell";
import { RenderedImageCell } from "./RenderedImageCell";

export function PipelineTable() {
  const e = useEditor();
  return (
    <div class="pipeline-surface">
      <table
        class="pipeline-table"
        aria-label="Images and applied effects"
        style={{ width: `${260 + e.images().length * 288}px` }}
      >
        <colgroup>
          <col style={{ width: "260px" }} />
          <For each={e.images()}>
            {() => <col style={{ width: "288px" }} />}
          </For>
        </colgroup>
        <thead>
          <tr class="pipeline-original-row">
            <th scope="col" class="effect-cell source-label sticky-effect">
              <span class="eyebrow">SHARED PIPELINE</span>
              <h1>Image pipeline</h1>
              <p>
                One column per image.
                <br />
                One row per effect.
              </p>
              <span class="source-row-label">
                <Icon name="image" size={15} />
                Original images
                <Icon name="arrow" size={16} />
              </span>
            </th>
            <For each={e.images()}>
              {(image) => <OriginalImageCell image={image} />}
            </For>
          </tr>
        </thead>
        <tbody>
          <For each={e.steps()}>
            {(step, index) => (
              <tr class="pipeline-effect-row" data-step-id={step.id}>
                <th
                  scope="row"
                  class={`effect-cell sticky-effect ${e.selected() === step.id ? "selected-effect" : ""} ${!step.enabled ? "bypassed-effect" : ""}`}
                >
                  <div class="effect-flow">
                    <span>{String(index() + 1).padStart(2, "0")}</span>
                    <i />
                    <Icon name="down" size={13} />
                  </div>
                  <EffectControl
                    step={step}
                    index={index()}
                    total={e.steps().length}
                  />
                </th>
                <For each={e.images()}>
                  {(image) => (
                    <RenderedImageCell
                      image={image}
                      step={step}
                      index={index()}
                      final={index() === e.steps().length - 1}
                    />
                  )}
                </For>
              </tr>
            )}
          </For>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" class="effect-cell sticky-effect add-effect-cell">
              <button
                class="add-effect"
                onClick={() => {
                  e.setQuery("");
                  e.setModal("add");
                }}
              >
                <Icon name="plus" size={17} />
                Add an effect<span>⌘ K</span>
              </button>
            </th>
            <Show when={e.images().length > 0}>
              <td colspan={e.images().length} class="pipeline-end-note">
                {e.steps().length
                  ? "Final row is ready to export. Select an image, then Export."
                  : "No effects yet. Originals are ready to export."}
              </td>
            </Show>
          </tr>
        </tfoot>
      </table>
      <Show when={!e.images().length}>
        <div class="pipeline-empty" role="status">
          <Icon name="image" size={30} />
          <h2>Add your first images</h2>
          <p>
            Drop images here or choose files.
            <br />
            Your effects stay in the left column.
          </p>
          <button class="add-images-button" onClick={e.openImport}>
            <Icon name="plus" size={16} />
            Add images
          </button>
        </div>
      </Show>
    </div>
  );
}
