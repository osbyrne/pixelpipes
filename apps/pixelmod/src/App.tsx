import { ClassicalEditor } from "./components/ClassicalEditor";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "./styles";
import { createEditor } from "./editor/create-editor";
import { EditorContext } from "./editor/context";
import { Header } from "./components/Header";
import { StatusBar } from "./components/StatusBar";
import { Toast } from "./components/Toast";
import { Dialogs } from "./components/Dialogs";

export function App() {
  const editor = createEditor();
  return (
    <EditorContext value={editor}>
      <div {...stylex.attrs(s.app)}>
        <input
          ref={editor.bindFileInput}
          type="file"
          accept="image/*"
          hidden
          multiple
          onChange={(e) => {
            void editor.importFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
        <Header />
        <div {...stylex.attrs(s.body)}>
          <main {...stylex.attrs(s.workspace)}>
            <ClassicalEditor />
            <StatusBar />
          </main>
        </div>
        <Toast />
        <Dialogs />
      </div>
    </EditorContext>
  );
}
