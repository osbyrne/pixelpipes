import type { Step } from "@pixel/effects";
import { definitions } from "@pixel/effects";
import { effectPresentation } from "@pixel/ui/effect-presentation";
import { EffectSlider } from "@pixel/ui/EffectSlider";
import { useEditor } from "../../editor/context";
import { Icon } from "@pixel/ui/Icon";
import { IconButton } from "@pixel/ui/IconButton";

export function EffectControl(props: {
  step: Step;
  index: number;
  total: number;
}) {
  const e = useEditor();
  return (
    <div class="effect-card">
      <div class="effect-heading">
        <button
          class="effect-title"
          onClick={() => e.setSelected(props.step.id)}
        >
          <span class={`step-icon ${props.step.type}`}>
            <Icon name={effectPresentation[props.step.type].icon} size={17} />
          </span>
          {props.step.name}
        </button>
        <button
          class={`switch ${props.step.enabled ? "on" : ""}`}
          role="switch"
          aria-label={`Enable ${props.step.name}`}
          aria-checked={props.step.enabled ? "true" : "false"}
          onClick={() => e.toggle(props.step.id)}
        >
          <i />
        </button>
      </div>
      <div class="effect-value">
        <label for={`value-${props.step.id}`}>
          {props.step.enabled ? "Amount" : "Bypassed"}
        </label>
        <output>
          {props.step.value > 0 ? "+" : ""}
          {props.step.value}
          {definitions[props.step.type].unit &&
            ` ${definitions[props.step.type].unit}`}
        </output>
      </div>
      <EffectSlider
        id={`value-${props.step.id}`}
        label={`${props.step.name} amount`}
        min={definitions[props.step.type].min}
        max={definitions[props.step.type].max}
        step={props.step.type === "exposure" ? 0.05 : 1}
        value={props.step.value}
        onEditStart={() => {
          e.setSelected(props.step.id);
          e.checkpoint();
        }}
        onChange={(value) => {
          e.setSelected(props.step.id);
          e.update(value, false, props.step.id);
        }}
      />
      <div class="effect-footer">
        <span>Applies to all images</span>
        <div>
          <IconButton
            name="up"
            title={`Move ${props.step.name} earlier`}
            disabled={props.index === 0}
            onClick={() => e.move(-1, props.step.id)}
          />
          <IconButton
            name="down"
            title={`Move ${props.step.name} later`}
            disabled={props.index === props.total - 1}
            onClick={() => e.move(1, props.step.id)}
          />
          <IconButton
            name="trash"
            title={`Delete ${props.step.name}`}
            onClick={() => e.remove(props.step.id)}
          />
        </div>
      </div>
    </div>
  );
}
