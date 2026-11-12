import { For, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { useEditor } from "../editor/context";
import { Sidebar } from "./Sidebar";
import { Inspector } from "./Inspector";
import { Canvas } from "./Canvas";
import { Icon } from "@pixel/ui/Icon";

export function ClassicalEditor() {
  const e = useEditor();
  return (
    <section class="classical-editor" aria-label="Classical image editor">
      <div class="classical-caption">
        <span>Classical editor</span>
        <span>Preview one photo · effects are shared across all images</span>
      </div>
      <div class="classical-panels">
        <Sidebar />
        <div {...stylex.attrs(s.workspace)}>
          <div class="photo-tabs" aria-label="Open images">
            <For each={e.backend.images()}>
              {(image) => (
                <div class="photo-tab">
                  <button
                    class={`photo-tab-select ${e.active()?.id === image.id ? "active" : ""}`}
                    aria-label={`Select ${image.filename}`}
                    aria-pressed={e.active()?.id === image.id ? "true" : "false"}
                    onClick={() => {
                      e.setActiveImage(image.id);
                      e.setPan({ x: 0, y: 0 });
                    }}
                  >
                    <img src={image.url} alt="" />
                    <span>{image.filename}</span>
                  </button>
                  <button
                    class="photo-tab-remove"
                    aria-label={`Remove ${image.filename}`}
                    title={`Remove ${image.filename}`}
                    onClick={() => e.removeImage(image.id)}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              )}
            </For>
            <button onClick={e.openImport}>
              <Icon name="plus" size={16} />
              Add images
            </button>
          </div>
          <Show
            when={e.backend.active()}
            fallback={
              <div class="classic-empty">
                <p>Import images to start editing.</p>
                <button onClick={e.openImport}>Add images</button>
              </div>
            }
          >
            <Canvas />
          </Show>
        </div>
        <Inspector />
      </div>
    </section>
  );
}
