import { For, Show, createMemo, createSignal } from "solid-js";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIcon,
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
};

export function createEffectPickerController() {
  return createMenuController<EffectPickerPayload>();
}

function dispatchEffectMenuAction(
  value: string,
  onSelect: (operation: Operation) => void,
) {
  if (!value) return;
  if (Object.hasOwn(definitions, value)) onSelect(value as Operation);
}

const menuSurfaceClass =
  "max-h-[min(460px,var(--available-height,460px))] overflow-y-auto m-0 rounded-2xl border border-border-strong bg-surface-raised p-2 text-foreground shadow-[0_18px_46px_rgb(0_0_0/0.16)] outline-none transition-opacity duration-120 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 liquid:glass-float";

const menuItemClass =
  "group flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-transparent bg-transparent px-2 py-1.5 text-left outline-none transition-[background-color,border-color,box-shadow] duration-100 hover:border-border hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] data-[highlighted]:border-border data-[highlighted]:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] data-[open]:border-border data-[open]:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] liquid:hover:border-glass-edge liquid:hover:shadow-[var(--glass-rim)] liquid:data-[highlighted]:border-glass-edge liquid:data-[highlighted]:shadow-[var(--glass-rim)] liquid:data-[open]:border-glass-edge liquid:data-[open]:shadow-[var(--glass-rim)]";

function EffectCategorySubmenus() {
  return (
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
                          <Icon name={effectPresentation[op].icon} size={15} />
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
  );
}

export function EffectPickerMenu(props: {
  controller: MenuController<EffectPickerPayload>;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
}) {
  const [query, setQuery] = createSignal("");
  let searchInput: HTMLInputElement | undefined;

  const focusSearch = () => {
    const apply = () => {
      searchInput?.focus({ preventScroll: true });
    };
    queueMicrotask(apply);
    requestAnimationFrame(apply);
  };

  const filteredOperations = createMemo<Operation[]>(() => {
    const q = query().trim().toLowerCase();
    if (!q) return [];
    const matches: Operation[] = [];
    for (const group of effectGroups) {
      for (const op of group.operations) {
        if (
          definitions[op].name.toLowerCase().includes(q) ||
          group.category.toLowerCase().includes(q) ||
          effectPresentation[op].description.toLowerCase().includes(q)
        ) {
          matches.push(op);
        }
      }
    }
    return matches;
  });

  return (
    <Menu
      controller={props.controller}
      onOpenChange={(open) => {
        if (open) {
          setQuery("");
          focusSearch();
        } else {
          setQuery("");
        }
      }}
      onAction={(value) => {
        const payload = props.controller.getPayload();
        if (payload) {
          dispatchEffectMenuAction(value, payload.onSelect);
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
            <div class="mt-2 px-1">
              <div class="flex items-center gap-2 rounded-xl border border-border bg-background px-2.5 py-1.5 text-muted transition-[border-color,box-shadow] duration-150 focus-within:border-foreground focus-within:shadow-[0_0_0_2px_color-mix(in_srgb,var(--foreground)_14%,transparent)] liquid:glass-input liquid:focus-within:border-glass-edge-strong">
                <Icon name="search" size={14} />
                <input
                  ref={(el) => {
                    searchInput = el;
                    focusSearch();
                  }}
                  type="text"
                  autofocus
                  aria-label="Search effects"
                  placeholder="Search effects…"
                  class="min-w-0 flex-1 border-0 bg-transparent text-[11px] text-foreground outline-none placeholder:text-muted focus-visible:outline-none"
                  value={query()}
                  onInput={(event) => setQuery(event.currentTarget.value)}
                  onPointerDown={(event) => event.stopPropagation()}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") return;
                    if (event.key === "Enter") {
                      const first = filteredOperations()[0];
                      const payload = props.controller.getPayload();
                      if (first && payload) {
                        event.preventDefault();
                        event.stopPropagation();
                        payload.onSelect(first);
                        props.controller.close();
                      }
                      return;
                    }
                    // Keep typing and cursor navigation inside the search input
                    // instead of triggering menu typeahead or roving focus.
                    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
                      event.stopPropagation();
                    }
                  }}
                />
              </div>
            </div>
            <Show
              when={query().trim().length > 0}
              fallback={<EffectCategorySubmenus />}
            >
              <div class="mt-1.5 flex flex-col gap-0.5">
                <Show
                  when={filteredOperations().length > 0}
                  fallback={
                    <p class="m-0 px-2.5 py-3 text-[11px] text-muted">
                      No matching effects.
                    </p>
                  }
                >
                  <For each={filteredOperations()}>
                    {(op) => (
                      <MenuItem
                        class={menuItemClass}
                        value={op}
                        label={definitions[op].name}
                      >
                        <MenuItemIcon class="inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                          <Icon name={effectPresentation[op].icon} size={15} />
                        </MenuItemIcon>
                        <span class="min-w-0 flex-1">
                          <strong class="block text-[11px] font-medium text-foreground">
                            {definitions[op].name}
                          </strong>
                          <small class="mt-0.5 block truncate text-[9px] text-muted">
                            {definitions[op].category} ·{" "}
                            {effectPresentation[op].description}
                          </small>
                        </span>
                        <MenuItemIcon class="inline-flex text-muted group-hover:text-foreground group-data-[highlighted]:text-foreground">
                          <Icon name="plus" size={14} />
                        </MenuItemIcon>
                      </MenuItem>
                    )}
                  </For>
                </Show>
              </div>
            </Show>
          </MenuGroup>
        )}
      </MenuContent>
    </Menu>
  );
}
