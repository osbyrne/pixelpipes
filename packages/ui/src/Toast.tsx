import type { Accessor } from "solid-js";
import { Show } from "solid-js";
import { Icon } from "./Icon";

export function Toast(props: { message: Accessor<string> }) {
  return (
    <Show when={props.message()}>
      <div class="toast" role="status">
        <Icon name="check" size={16} />
        {props.message()}
      </div>
    </Show>
  );
}
