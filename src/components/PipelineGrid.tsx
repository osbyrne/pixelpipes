import { For, Show } from "solid-js";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control";
import { Icon } from "../ui/Icon";
import { useEditor } from "../editor/context";
import { getBranchLabel } from "../model/recipe-tree";
import { PipelineTable } from "./pipeline/PipelineTable";

export function PipelineGrid() {
  const e = useEditor();

  return (
    <section class="batch-workspace" aria-label="Batch image pipeline">
      <div class="batch-toolbar">
        <div>
          <Icon name="pipeline" size={19} />
          <strong>Image pipeline</strong>
          <span class="batch-divider" />
          <span>
            {e.images().length} {e.images().length === 1 ? "image" : "images"} ·{" "}
            {e.activeBranchNodes().length}{" "}
            {e.activeBranchNodes().length === 1 ? "effect" : "effects"}
          </span>
          <Show when={e.leaves().length > 1}>
            <span class="batch-divider" />
            <SegmentedControl
              class="branch-bar"
              aria-label="Active branch"
              value={e.activeBranchId()}
              onValueChange={(leafId) => {
                if (leafId) e.selectBranch(leafId);
              }}
            >
              <SegmentedControlIndicator class="branch-bar-indicator" />
              <For each={e.leaves()}>
                {(leaf) => (
                  <SegmentedControlItem class="branch-pill" value={leaf.id}>
                    {getBranchLabel(e.document(), leaf.id, e.leaves())}
                  </SegmentedControlItem>
                )}
              </For>
            </SegmentedControl>
          </Show>
        </div>
        <div class="batch-toolbar-actions">
          <span class="batch-hint">
            <span class={`cache-dot ${e.busy() ? "working" : ""}`} />
            {!e.images().length
              ? "No images loaded"
              : e.busy()
                ? "Rendering previews…"
                : "Previews cached locally"}
          </span>
          <button class="add-images-button" onClick={e.openImport}>
            <Icon name="plus" size={16} />
            Add images
          </button>
        </div>
      </div>
      <div class="batch-scroll">
        <PipelineTable />
      </div>
    </section>
  );
}
