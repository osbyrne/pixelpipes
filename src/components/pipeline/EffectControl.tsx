import { createMemo } from "solid-js";
import { Switch, SwitchThumb } from "@ui-sdk/solid/switch";
import { definitions } from "../../effects";
import { effectPresentation } from "../../ui/effect-presentation";
import { EffectSlider } from "../../ui/EffectSlider";
import { Icon } from "../../ui/Icon";
import { IconButton } from "../../ui/IconButton";
import { useEditor } from "../../editor/context";
import {
  countBranchesThroughNode,
  type RecipeNode,
} from "../../model/recipe-tree";

export function EffectControl(props: {
  node: RecipeNode;
  onBranch: (event: MouseEvent) => void;
}) {
  const e = useEditor();
  const branchCount = createMemo(() =>
    countBranchesThroughNode(e.document(), props.node.id),
  );

  return (
    <div class="effect-card">
      <div class="effect-heading">
        <button
          class="effect-title"
          onClick={() => e.selectNode(props.node.id)}
        >
          <span class={`step-icon ${props.node.step.type}`}>
            <Icon
              name={effectPresentation[props.node.step.type].icon}
              size={17}
            />
          </span>
          {props.node.step.name}
        </button>
        <Switch
          class="switch"
          aria-label={`Enable ${props.node.step.name}`}
          checked={props.node.step.enabled}
          onCheckedChange={(checked) =>
            e.updateNode(props.node.id, { enabled: checked })
          }
        >
          <SwitchThumb class="switch-thumb" />
        </Switch>
      </div>
      <div class="effect-value">
        <label for={`value-${props.node.id}`}>
          {props.node.step.enabled ? "Amount" : "Bypassed"}
        </label>
        <output>
          {props.node.step.value > 0 ? "+" : ""}
          {props.node.step.value}
          {definitions[props.node.step.type].unit &&
            ` ${definitions[props.node.step.type].unit}`}
        </output>
      </div>
      <EffectSlider
        id={`value-${props.node.id}`}
        label={`${props.node.step.name} amount`}
        min={definitions[props.node.step.type].min}
        max={definitions[props.node.step.type].max}
        step={props.node.step.type === "exposure" ? 0.05 : 1}
        value={props.node.step.value}
        onEditStart={() => {
          e.selectNode(props.node.id);
          e.checkpoint();
        }}
        onEditEnd={e.endGesture}
        onChange={(value) => {
          e.selectNode(props.node.id);
          e.updateNode(props.node.id, { value });
        }}
      />
      <div class="effect-footer">
        <span>
          {branchCount() > 1
            ? `Shared · ${branchCount()} branches`
            : "Applies to all images"}
        </span>
        <div>
          <IconButton
            name="up"
            title={`Move ${props.node.step.name} earlier`}
            disabled={!e.canMove(props.node.id, -1)}
            onClick={() => e.move(props.node.id, -1)}
          />
          <IconButton
            name="down"
            title={`Move ${props.node.step.name} later`}
            disabled={!e.canMove(props.node.id, 1)}
            onClick={() => e.move(props.node.id, 1)}
          />
          <IconButton
            name="split"
            title={`Branch from ${props.node.step.name}`}
            onClick={props.onBranch}
          />
          <IconButton
            name="trash"
            title={`Delete ${props.node.step.name}`}
            onClick={() => e.removeStep(props.node.id)}
          />
        </div>
      </div>
    </div>
  );
}
