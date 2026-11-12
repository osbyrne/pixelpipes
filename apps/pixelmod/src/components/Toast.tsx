import { Toast as ToastPresentation } from "@pixel/ui/Toast";
import { useEditor } from "../editor/context";

export function Toast() {
  const { toast } = useEditor();
  return <ToastPresentation message={toast} />;
}
