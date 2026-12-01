import { createContext, useContext } from "solid-js";
import type { Editor } from "./create-editor";

export const EditorContext = createContext<Editor>();

export function useEditor(): Editor {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("Editor context is not available");
  return editor;
}
