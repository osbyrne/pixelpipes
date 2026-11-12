import { createContext, useContext } from "solid-js";
import type { Editor } from "./create-editor";

export const EditorContext = createContext<Editor>();

export function useEditor(): Editor {
  return useContext(EditorContext);
}
