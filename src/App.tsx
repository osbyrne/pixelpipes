import { createSignal, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { Icon } from "./ui/Icon";
import { styles as s } from "./styles";
import { createEditor } from "./editor/create-editor";
import { EditorContext } from "./editor/context";
import { Header } from "./components/Header";
import { PipelineGrid } from "./components/PipelineGrid";
import { TreeWorkspace } from "./components/TreeWorkspace";
import { Toast } from "./components/Toast";
import { Dialogs } from "./components/Dialogs";

export function App() {
  const editor = createEditor();
  const [dragging, setDragging] = createSignal(false);
  let dragDepth = 0;

  return (
    <EditorContext value={editor}>
      <div {...stylex.attrs(s.app)}>
        <input
          ref={editor.bindFileInput}
          type="file"
          accept="image/*"
          hidden
          multiple
          onChange={(event) => {
            void editor.importFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
        <Header />
        <div {...stylex.attrs(s.body)}>
          <main
            {...stylex.attrs(s.workspace)}
            class={`workspace-shell ${dragging() ? "is-dragging" : ""}`}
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
              void editor.importFiles(event.dataTransfer?.files || null);
            }}
          >
            <Show
              when={editor.view() === "pipes"}
              fallback={<TreeWorkspace />}
            >
              <PipelineGrid />
            </Show>
            <Show when={dragging()}>
              <div class="batch-drop-overlay">
                <Icon name="image" size={38} />
                <strong>Add images to your workspace</strong>
                <span>Drop your batch anywhere here</span>
              </div>
            </Show>
          </main>
        </div>
        <Toast />
        <Dialogs />
      </div>
    </EditorContext>
  );
}
