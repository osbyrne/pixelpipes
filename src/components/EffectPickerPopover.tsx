import { For, Show } from "solid-js";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
  MenuShortcut,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  createMenuController,
  type MenuController,
} from "@ui-sdk/solid/menu";
import { definitions, effectGroups, type Operation } from "../effects";
import { Icon } from "../ui/Icon";
import {
  categoryPresentation,
  effectPresentation,
} from "../ui/effect-presentation";

export type EffectPickerPayload = {
  title: string;
  subtitle: string;
  onSelect: (operation: Operation) => void;
  onBrowseAll?: () => void;
};

const BROWSE_ALL_VALUE = "__browse_all__";

export function createEffectPickerController() {
  return createMenuController<EffectPickerPayload>();
}

function dispatchEffectMenuAction(
  value: string,
  onSelect: (operation: Operation) => void,
  onBrowseAll?: () => void,
) {
  if (!value) return;
  if (value === BROWSE_ALL_VALUE) onBrowseAll?.();
  else if (Object.hasOwn(definitions, value)) onSelect(value as Operation);
}

function EffectCategorySubmenus(props: { showBrowseAll?: boolean }) {
  return (
    <>
      <div class="effect-picker-list">
        <For each={effectGroups}>
          {(group) => (
            <MenuSub>
              <MenuSubTrigger class="effect-submenu-trigger">
                <MenuItemIcon class="step-icon">
                  <Icon name={categoryPresentation[group.category].icon} size={15} />
                </MenuItemIcon>
                <span class="effect-picker-copy">
                  <strong>{group.category}</strong>
                  <small>{categoryPresentation[group.category].description}</small>
                </span>
                <span class="effect-submenu-count">{group.operations.length}</span>
                <Icon name="chevron" size={14} />
              </MenuSubTrigger>
              <MenuSubContent
                class="effect-picker-popover effect-submenu-content"
                sideOffset={6}
                collisionPadding={12}
              >
                <MenuGroup>
                  <MenuGroupLabel class="effect-picker-header">
                    <strong>{group.category}</strong>
                    <span>{group.operations.length} effects · A–Z</span>
                  </MenuGroupLabel>
                  <div class="effect-picker-list">
                    <For each={group.operations}>
                      {(op) => (
                        <MenuItem
                          class="effect-picker-item"
                          value={op}
                          label={definitions[op].name}
                        >
                          <MenuItemIcon class={`step-icon ${op}`}>
                            <Icon name={effectPresentation[op].icon} size={15} />
                          </MenuItemIcon>
                          <span class="effect-picker-copy">
                            <strong>{definitions[op].name}</strong>
                            <small>{effectPresentation[op].description}</small>
                          </span>
                          <MenuItemIcon class="effect-picker-plus">
                            <Icon name="plus" size={14} />
                          </MenuItemIcon>
                        </MenuItem>
                      )}
                    </For>
                  </div>
                </MenuGroup>
              </MenuSubContent>
            </MenuSub>
          )}
        </For>
      </div>
      <Show when={props.showBrowseAll !== false}>
        <MenuSeparator class="effect-menu-separator" />
        <MenuItem
          class="effect-picker-item effect-browse-all"
          value={BROWSE_ALL_VALUE}
          label="Search all effects"
          shortcut="mod+k"
        >
          <MenuItemIcon class="step-icon">
            <Icon name="search" size={14} />
          </MenuItemIcon>
          <span class="effect-picker-copy">
            <strong>Search all effects…</strong>
          </span>
          <MenuShortcut class="effect-menu-shortcut" />
        </MenuItem>
      </Show>
    </>
  );
}

export function EffectPickerMenu(props: {
  controller: MenuController<EffectPickerPayload>;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
}) {
  return (
    <Menu
      controller={props.controller}
      onAction={(value) => {
        const payload = props.controller.getPayload();
        if (payload) {
          dispatchEffectMenuAction(value, payload.onSelect, payload.onBrowseAll);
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
              <span>{state.payload?.subtitle ?? "Browse by category"}</span>
            </MenuGroupLabel>
            <EffectCategorySubmenus showBrowseAll={Boolean(state.payload?.onBrowseAll)} />
          </MenuGroup>
        )}
      </MenuContent>
    </Menu>
  );
}
