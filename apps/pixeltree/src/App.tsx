import { Pixeltree } from "./components/Pixeltree";
import { createTreeEditor } from "./tree/create-tree-editor";

export function App() {
  const editor = createTreeEditor();
  return <Pixeltree editor={editor} />;
}
