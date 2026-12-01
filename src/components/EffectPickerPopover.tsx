import { For } from "solid-js";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  createMenuController,
  type MenuController,
} from "@ui-sdk/solid/menu";
import { definitions, type Operation } from "../effects";
import { Icon } from "../ui/Icon";
import { effectPresentation } from "../ui/effect-presentation";

export type EffectPickerPayload = {
  title: string;
  subtitle: string;
  onSelect: (operation: Operation) => void;
};

export function createEffectPickerController() {
  return createMenuController<EffectPickerPayload>();
}

const operations = Object.keys(definitions) as Operation[];

export function EffectPickerMenu(props: {
  controller: MenuController<EffectPickerPayload>;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
}) {
  return (
    <Menu
      controller={props.controller}
      onAction={(value) => {
        if (value && Object.hasOwn(definitions, value)) {
          props.controller.getPayload()?.onSelect(value as Operation);
        }
      }}
    >
      <MenuContent<EffectPickerPayload>
        class="effect-picker-popover"
        side={props.side ?? "bottom"}
        align={props.align ?? "start"}
        sideOffset={8}
        collisionPadding={12}
      >
        {(state) => (
          <MenuGroup>
            <MenuGroupLabel class="effect-picker-header">
              <strong>{state.payload?.title ?? "Add effect"}</strong>
              <span>{state.payload?.subtitle ?? ""}</span>
            </MenuGroupLabel>
            <div class="effect-picker-list">
              <For each={operations}>
                {(operation) => (
                  <MenuItem
                    class="effect-picker-item"
                    value={operation}
                    label={definitions[operation].name}
                  >
                    <MenuItemIcon class={`step-icon ${operation}`}>
                      <Icon
                        name={effectPresentation[operation].icon}
                        size={15}
                      />
                    </MenuItemIcon>
                    <span class="effect-picker-copy">
                      <strong>{definitions[operation].name}</strong>
                      <small>{effectPresentation[operation].description}</small>
                    </span>
                    <MenuItemIcon class="effect-picker-plus">
                      <Icon name="plus" size={14} />
                    </MenuItemIcon>
                  </MenuItem>
                )}
              </For>
            </div>
          </MenuGroup>
        )}
      </MenuContent>
    </Menu>
  );
}
