import { createMemo, Show } from "solid-js";
import type { PipelineImage } from "@pixel/linear-editor/image";
import type { Step } from "@pixel/effects";
import { stageKeys } from "@pixel/image-runtime";
import { useEditor } from "../../editor/context";
import { Icon } from "@pixel/ui/Icon";

export function RenderedImageCell(props: {
  image: PipelineImage;
  step: Step;
  index: number;
  final: boolean;
}) {
  const e = useEditor();
  // Match the effect prefix, never an old array index after reordering or deletion.
  const stage = createMemo(() => {
    const key = stageKeys(
      props.image.sourceHash,
      e.steps(),
      props.image.previewWidth,
      props.image.previewHeight,
    )[props.index];
    return props.image.stages.find((candidate) => candidate.key === key);
  });
  return (
    <td
      data-image-id={props.image.id}
      class={`image-cell rendered-cell ${!props.step.enabled ? "bypassed-stage" : ""}`}
    >
      <div class="stage-flow">
        <Icon name="down" size={17} />
      </div>
      <button
        class="stage-image"
        aria-label={`${props.image.filename} after ${props.step.name}`}
        onClick={() => {
          e.setActiveImage(props.image.id);
          e.setSelected(props.step.id);
        }}
      >
        <Show
          when={stage()?.url}
          fallback={
            <span class="stage-pending">
              {props.image.error ? "Preview unavailable" : "Rendering…"}
            </span>
          }
        >
          <img
            src={stage()?.url}
            alt={`${props.image.filename} after ${props.index + 1} effects: ${props.step.name}`}
          />
        </Show>
        <Show when={props.final}>
          <span class="image-tag final-tag">FINAL OUTPUT</span>
        </Show>
      </button>
      <div class="image-meta">
        <span>
          {props.step.enabled
            ? `After ${props.step.name.toLowerCase()}`
            : "Effect bypassed"}
        </span>
        <span>
          {stage() ? "Cached" : props.image.error ? "Error" : "Updating…"}
        </span>
      </div>
    </td>
  );
}
