import { createSignal, Show } from "solid-js";
import { useEditor } from "../editor/context";
import { Icon } from "@pixel/ui/Icon";
import { PipelineTable } from "./pipeline/PipelineTable";

export function PipelineGrid() {
  const e = useEditor();
  const [dragging, setDragging] = createSignal(false);
  let dragDepth = 0;
  return (
    <section
      class={`batch-workspace ${dragging() ? "is-dragging" : ""}`}
      aria-label="Batch image pipeline"
      onDragEnter={(event) => {
        event.preventDefault();
        if (event.dataTransfer?.types.includes("Files")) {
          dragDepth++;
          setDragging(true);
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        if (--dragDepth <= 0) {
          dragDepth = 0;
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepth = 0;
        setDragging(false);
        void e.importFiles(event.dataTransfer?.files || null);
      }}
    >
      <div class="batch-toolbar">
        <div>
          <Icon name="pipeline" size={19} />
          <strong>Image pipeline</strong>
          <span class="batch-divider" />
          <span>
            {e.images().length} images · {e.steps().length} effects
          </span>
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
      <Show when={dragging()}>
        <div class="batch-drop-overlay">
          <Icon name="image" size={38} />
          <strong>Add images to your pipeline</strong>
          <span>Drop your batch anywhere here</span>
        </div>
      </Show>
    </section>
  );
}
