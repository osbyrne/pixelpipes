import { createSignal, Show } from "solid-js";
import { Icon } from "./ui/Icon";
import { LiquidTheme, SystemTheme } from "./ui/ThemeSync";
import { createEditor } from "./editor/create-editor";
import { EditorContext } from "./editor/context";
import { Header } from "./components/Header";
import { TreeWorkspace } from "./components/TreeWorkspace";
import { Toast } from "./components/Toast";
import { Dialogs } from "./components/Dialogs";

export function App() {
  const editor = createEditor();
  const [dragging, setDragging] = createSignal(false);
  let dragDepth = 0;

  return (
    <LiquidTheme>
      <SystemTheme />
      <EditorContext value={editor}>
        <div class="relative flex h-dvh min-h-[600px] flex-col overflow-hidden bg-background text-foreground">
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
          <div class="flex min-h-0 flex-1">
            <main
              class={[
                "workspace-shell relative flex min-h-0 min-w-0 flex-1 flex-col",
                dragging() && "is-dragging",
              ]}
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
              <TreeWorkspace />
              <Show when={dragging()}>
                <div class="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center gap-3.5 rounded-3xl border-2 border-dashed border-foreground bg-background/92 text-foreground liquid:glass-float">
                  <Icon name="image" size={38} />
                  <strong class="text-[22px] font-medium">
                    Add images to your workspace
                  </strong>
                  <span class="text-foreground-soft">
                    Drop your batch anywhere here
                  </span>
                </div>
              </Show>
            </main>
          </div>
          <Toast />
          <Dialogs />
        </div>
      </EditorContext>
    </LiquidTheme>
  );
}
