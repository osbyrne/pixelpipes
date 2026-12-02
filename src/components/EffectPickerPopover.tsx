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

const menuSurfaceClass =
  "max-h-[min(460px,var(--available-height,460px))] overflow-y-auto m-0 rounded-2xl border border-border-strong bg-surface-raised p-2 text-foreground shadow-[0_18px_46px_rgb(0_0_0/0.16)] outline-none transition-opacity duration-120 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 liquid:glass-float";

const menuItemClass =
  "group flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-transparent bg-transparent px-2 py-1.5 text-left outline-none transition-[background-color,border-color,box-shadow] duration-100 hover:border-border hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] data-[highlighted]:border-border data-[highlighted]:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] data-[open]:border-border data-[open]:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] liquid:hover:border-glass-edge liquid:hover:shadow-[var(--glass-rim)] liquid:data-[highlighted]:border-glass-edge liquid:data-[highlighted]:shadow-[var(--glass-rim)] liquid:data-[open]:border-glass-edge liquid:data-[open]:shadow-[var(--glass-rim)]";

function EffectCategorySubmenus(props: { showBrowseAll?: boolean }) {
  return (
    <>
      <div class="mt-1.5 flex flex-col gap-0.5">
        <For each={effectGroups}>
          {(group) => (
            <MenuSub>
              <MenuSubTrigger class={menuItemClass}>
                <MenuItemIcon class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground-soft liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                  <Icon
                    name={categoryPresentation[group.category].icon}
                    size={15}
                  />
                </MenuItemIcon>
                <span class="min-w-0 flex-1">
                  <strong class="block text-[11px] font-medium text-foreground">
                    {group.category}
                  </strong>
                  <small class="mt-0.5 block truncate text-[9px] text-muted">
                    {categoryPresentation[group.category].description}
                  </small>
                </span>
                <span class="rounded-full bg-surface px-1.5 py-0.5 text-[10px] text-muted tabular-nums liquid:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)]">
                  {group.operations.length}
                </span>
                <span class="inline-flex text-muted group-data-[highlighted]:text-foreground group-data-[open]:text-foreground">
                  <Icon name="chevron" size={14} />
                </span>
              </MenuSubTrigger>
              <MenuSubContent
                class={`effect-picker-popover effect-submenu-content w-[276px] ${menuSurfaceClass}`}
                sideOffset={6}
                collisionPadding={12}
              >
                <MenuGroup>
                  <MenuGroupLabel class="border-b border-border-subtle px-2 pt-1.5 pb-2.5">
                    <strong class="block text-[12px] font-medium text-foreground">
                      {group.category}
                    </strong>
                    <span class="mt-0.5 block text-[10px] text-muted">
                      {group.operations.length} effects · A–Z
                    </span>
                  </MenuGroupLabel>
                  <div class="mt-1.5 flex flex-col gap-0.5">
                    <For each={group.operations}>
                      {(op) => (
                        <MenuItem
                          class={menuItemClass}
                          value={op}
                          label={definitions[op].name}
                        >
                          <MenuItemIcon class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                            <Icon
                              name={effectPresentation[op].icon}
                              size={15}
                            />
                          </MenuItemIcon>
                          <span class="min-w-0 flex-1">
                            <strong class="block text-[11px] font-medium text-foreground">
                              {definitions[op].name}
                            </strong>
                            <small class="mt-0.5 block truncate text-[9px] text-muted">
                              {effectPresentation[op].description}
                            </small>
                          </span>
                          <MenuItemIcon class="inline-flex text-muted group-hover:text-foreground group-data-[highlighted]:text-foreground">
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
        <MenuSeparator class="mx-1 my-1.5 h-px bg-border-subtle" />
        <MenuItem
          class={menuItemClass}
          value={BROWSE_ALL_VALUE}
          label="Search all effects"
          shortcut="mod+k"
        >
          <MenuItemIcon class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground-soft liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
            <Icon name="search" size={14} />
          </MenuItemIcon>
          <span class="min-w-0 flex-1">
            <strong class="block text-[11px] font-medium text-foreground">
              Search all effects…
            </strong>
          </span>
          <MenuShortcut class="ml-auto font-mono text-[10px] text-muted" />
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
        class={`effect-picker-popover w-[272px] ${menuSurfaceClass}`}
        side={props.side ?? "bottom"}
        align={props.align ?? "start"}
        sideOffset={8}
        collisionPadding={12}
      >
        {(state) => (
          <MenuGroup>
            <MenuGroupLabel class="border-b border-border-subtle px-2 pt-1.5 pb-2.5">
              <strong class="block text-[12px] font-medium text-foreground">
                {state.payload?.title ?? "Add effect"}
              </strong>
              <span class="mt-0.5 block text-[10px] text-muted">
                {state.payload?.subtitle ?? "Browse by category"}
              </span>
            </MenuGroupLabel>
            <EffectCategorySubmenus
              showBrowseAll={Boolean(state.payload?.onBrowseAll)}
            />
          </MenuGroup>
        )}
      </MenuContent>
    </Menu>
  );
}
