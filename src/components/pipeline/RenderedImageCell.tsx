import { createMemo, Show } from "solid-js";
import { Icon } from "../../ui/Icon";
import { useEditor } from "../../editor/context";
import type { LoadedImage } from "../../editor/create-editor";
import type { RecipeNode } from "../../model/recipe-tree";

export function RenderedImageCell(props: {
  image: LoadedImage;
  node: RecipeNode;
  index: number;
  final: boolean;
  onInsertBefore: (event: MouseEvent) => void;
}) {
  const e = useEditor();
  const render = createMemo(() => e.getNodeRender(props.image, props.node.id));

  return (
    <td
      data-image-id={props.image.id}
      class={`image-cell rendered-cell ${!props.node.step.enabled ? "bypassed-stage" : ""}`}
    >
      <div class="stage-flow">
        <span class="stage-flow-arrow">
          <Icon name="down" size={17} />
        </span>
        <button
          class="stage-insert-btn"
          aria-label={`Insert effect before ${props.node.step.name} on ${props.image.filename}`}
          title={`Insert effect before ${props.node.step.name}`}
          onClick={props.onInsertBefore}
        >
          <Icon name="plus" size={13} />
        </button>
      </div>
      <button
        class="stage-image"
        aria-label={`${props.image.filename} after ${props.node.step.name}`}
        onClick={() => e.selectNode(props.node.id, props.image.id)}
      >
        <Show
          when={render().status === "ready" && render().url}
          fallback={
            <span class="stage-pending">
              {render().status === "error" ? "Preview unavailable" : "Rendering…"}
            </span>
          }
        >
          <img
            src={render().url}
            alt={`${props.image.filename} after ${props.index + 1} effects: ${props.node.step.name}`}
          />
        </Show>
        <Show when={props.final}>
          <span class="image-tag final-tag">FINAL OUTPUT</span>
        </Show>
      </button>
      <div class="image-meta">
        <span>
          {props.node.step.enabled
            ? `After ${props.node.step.name.toLowerCase()}`
            : "Effect bypassed"}
        </span>
        <span>
          {render().status === "ready"
            ? "Cached"
            : render().status === "error"
              ? "Error"
              : "Updating…"}
        </span>
      </div>
    </td>
  );
}
