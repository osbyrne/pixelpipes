import { Show } from "solid-js";
import { Icon } from "../icons";
import { useEditor } from "../editor/context";

export function Toast() {
  const { toast } = useEditor();
  return (
    <Show when={toast()}>
      <div class="toast" role="status">
        <Icon name="check" size={16} />
        {toast()}
      </div>
    </Show>
  );
}
