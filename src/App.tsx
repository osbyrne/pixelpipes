import * as stylex from "@stylexjs/stylex";
import { styles as s } from "./styles";
import { createEditor } from "./editor/create-editor";
import { EditorContext } from "./editor/context";
import { Header } from "./components/Header";
import { ToolRail } from "./components/ToolRail";
import { Sidebar } from "./components/Sidebar";
import { Canvas } from "./components/Canvas";
import { Pipeline } from "./components/Pipeline";
import { StatusBar } from "./components/StatusBar";
import { Inspector } from "./components/Inspector";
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
          onChange={(e) => editor.importFile(e.currentTarget.files?.[0])}
        />
        <Header />
        <div {...stylex.attrs(s.body)}>
          <ToolRail />
          <Sidebar />
          <main {...stylex.attrs(s.workspace)}>
            <Canvas />
            <Pipeline />
            <StatusBar />
          </main>
          <Inspector />
        </div>
        <Toast />
        <Dialogs />
      </div>
    </EditorContext>
  );
}
