import { For, Show, createMemo } from "solid-js";
import { Input } from "@ui-sdk/solid/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/solid/select";
import { useShortcutHint } from "@ui-sdk/solid/shortcuts";
import { Icon } from "../ui/Icon";
import { Button } from "../ui/Button";
import { GlassSwitch } from "../ui/Switch";
import { EffectSlider } from "../ui/EffectSlider";
import { definitions, effectGroups } from "../effects";
import { effectPresentation } from "../ui/effect-presentation";
import { DialogShell } from "../ui/DialogShell";
import { useEditor } from "../editor/context";
import {
  resetLiquidUiPreferences,
  setLiquidUiPreferences,
  useLiquidUiEnabled,
  useLiquidUiPreferences,
} from "../lib/liquid-ui";

const exportFormats = [
  { value: "image/png", label: "PNG — Lossless quality" },
  { value: "image/jpeg", label: "JPEG — Smaller file size" },
];

const glassControls = [
  { key: "refraction", label: "Refraction", max: 100, unit: "%" },
  { key: "blur", label: "Blur", max: 20, unit: "px" },
  { key: "opacity", label: "Opacity", max: 100, unit: "%" },
] satisfies {
  key: "refraction" | "blur" | "opacity";
  label: string;
  max: number;
  unit: string;
}[];

export function Dialogs() {
  const e = useEditor();
  const liquidPreferences = useLiquidUiPreferences();
  const liquidEnabled = useLiquidUiEnabled();
  const addHint = useShortcutHint("mod+k");
  const undoHint = useShortcutHint("mod+z");
  const redoHint = useShortcutHint("mod+shift+z");
  const importHint = useShortcutHint("mod+o");

  const copy = () => {
    const m = e.modal();
    if (m === "add") {
      return [
        "Add an editing step",
        "A new possibility.",
        "Add an effect node to your shared recipe tree.",
      ];
    }
    if (m === "export") {
      return [
        "Export image",
        "Ready for the world.",
        `Export ${e.activeImage()?.filename ?? "image"} at full resolution.`,
      ];
    }
    if (m === "settings") {
      return [
        "Liquid UI settings",
        "Liquid UI.",
        "Tune the glass across floating islands, controls, menus, and dialogs. Changes apply immediately.",
      ];
    }
    return [
      "Help and shortcuts",
      "Find your flow.",
      "One shared effect tree applied across every image in your session.",
    ];
  };

  const filteredGroups = createMemo(() => {
    const q = e.query().trim().toLowerCase();
    return effectGroups
      .map((group) => ({
        category: group.category,
        operations: group.operations.filter(
          (op) =>
            !q ||
            definitions[op].name.toLowerCase().includes(q) ||
            group.category.toLowerCase().includes(q) ||
            effectPresentation[op].description.toLowerCase().includes(q),
        ),
      }))
      .filter((group) => group.operations.length > 0);
  });

  return (
    <DialogShell
      open={e.modal() !== null}
      onOpenChange={(open) => {
        if (!open) e.setModal(null);
      }}
      label={copy()[0]}
      title={copy()[1]}
      subtitle={copy()[2]}
    >
      <Show when={e.modal() === "add"}>
        <div class="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-muted transition-[border-color,box-shadow] duration-150 focus-within:border-foreground focus-within:shadow-[0_0_0_2px_color-mix(in_srgb,var(--foreground)_16%,transparent)] liquid:rounded-[14px] liquid:glass-input liquid:focus-within:border-glass-edge-strong">
          <Icon name="search" size={17} />
          <Input
            autofocus
            aria-label="Find an adjustment"
            class="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted focus-visible:outline-none"
            placeholder={`Search ${Object.keys(definitions).length} effects…`}
            value={e.query()}
            onValueChange={(val) => e.setQuery(val)}
          />
        </div>
        <div class="mt-3.5 flex max-h-[380px] flex-col gap-1 overflow-y-auto pr-1">
          <Show
            when={filteredGroups().length > 0}
            fallback={
              <p class="text-[11px] text-foreground-soft">
                No matching adjustments. Try “blur”, “sobel”, or “exposure”.
              </p>
            }
          >
            <For each={filteredGroups()}>
              {(group) => (
                <div class="mb-2.5 flex flex-col gap-0.5">
                  <div class="px-2 py-1 text-[10px] font-semibold tracking-[0.08em] text-muted uppercase">
                    {group.category}
                  </div>
                  <For each={group.operations}>
                    {(type) => (
                      <button
                        type="button"
                        class="flex w-full items-center gap-3 rounded-xl border border-transparent bg-transparent px-2 py-2 text-left transition-[background-color,border-color,box-shadow] duration-150 hover:border-border hover:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)] liquid:hover:border-glass-edge liquid:hover:shadow-[var(--glass-rim)]"
                        onClick={() => e.addEffect(type)}
                      >
                        <span class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)]">
                          <Icon name={effectPresentation[type].icon} />
                        </span>
                        <span class="min-w-0 flex-1 text-[12px] font-medium text-foreground">
                          {definitions[type].name}
                          <small class="mt-0.5 block text-[10px] font-normal text-muted">
                            {effectPresentation[type].description}
                          </small>
                        </span>
                        <span class="text-foreground-soft">
                          <Icon name="plus" size={16} />
                        </span>
                      </button>
                    )}
                  </For>
                </div>
              )}
            </For>
          </Show>
        </div>
      </Show>

      <Show when={e.modal() === "export"}>
        <img
          class="max-h-[220px] w-full rounded-xl bg-sunken object-contain"
          src={e.exportPreviewUrl()}
          alt="Export preview"
        />
        <div class="flex justify-between pt-3 pb-5 text-[10px] text-muted tabular-nums">
          <span>
            {e.activeImage()?.width ?? 0} × {e.activeImage()?.height ?? 0} px
          </span>
          <span>
            {e.exportSteps().filter((x) => x.enabled).length} active edits
          </span>
        </div>
        <Select
          items={exportFormats}
          value={e.exportFormat()}
          onValueChange={(next) => {
            if (next) e.setExportFormat(next);
          }}
        >
          <SelectLabel class="mb-2 block text-[11px] font-medium text-foreground-soft">
            File format
          </SelectLabel>
          <SelectTrigger class="flex w-full items-center justify-between rounded-xl border border-border bg-background px-3 py-2.5 text-[12px] text-foreground transition-[border-color,box-shadow] duration-150 hover:border-border-strong liquid:rounded-[14px] liquid:glass-input liquid:hover:border-glass-edge-strong">
            <SelectValue />
            <Icon name="down" size={14} />
          </SelectTrigger>
          <SelectContent
            class="z-60 m-0 w-[var(--anchor-width)] rounded-2xl border border-border-strong bg-surface-raised p-1.5 text-foreground shadow-[0_18px_46px_rgb(0_0_0/0.16)] liquid:glass-float"
            sideOffset={6}
          >
            <For each={exportFormats}>
              {(format) => (
                <SelectItem
                  class="flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[12px] transition-colors duration-100 data-[highlighted]:bg-[color-mix(in_srgb,var(--foreground)_9%,transparent)]"
                  value={format.value}
                >
                  <span>{format.label}</span>
                  <SelectItemIndicator class="inline-flex text-foreground">
                    <Icon name="check" size={14} />
                  </SelectItemIndicator>
                </SelectItem>
              )}
            </For>
          </SelectContent>
        </Select>
        <Button
          variant="primary"
          size="lg"
          class="mt-5 w-full"
          disabled={e.exporting()}
          onClick={() => void e.exportImage()}
        >
          <Icon name="download" size={17} />
          {e.exporting() ? "Preparing your image…" : "Download image"}
        </Button>
      </Show>

      <Show when={e.modal() === "settings"}>
        <div class="space-y-5">
          <div class="flex items-center justify-between gap-4 border-y border-border-subtle py-3.5">
            <div class="min-w-0">
              <div class="text-[13px] font-medium text-foreground">
                Liquid UI
              </div>
              <p class="mt-0.5 text-[11px] leading-relaxed text-muted">
                Refractive glass across islands, controls, and dialogs. Turn off
                for solid surfaces.
              </p>
            </div>
            <GlassSwitch
              checked={liquidEnabled()}
              aria-label="Liquid UI"
              data-testid="liquid-ui-toggle"
              onCheckedChange={(selected) =>
                setLiquidUiPreferences({ mode: selected ? "on" : "off" })
              }
            />
          </div>

          <div class="space-y-4">
            <For each={glassControls}>
              {(control) => (
                <div>
                  <div class="flex items-center justify-between text-[12px]">
                    <span class="font-medium text-foreground">
                      {control.label}
                    </span>
                    <span class="text-muted tabular-nums">
                      {liquidPreferences()[control.key]}
                      {control.unit}
                    </span>
                  </div>
                  <EffectSlider
                    label={control.label}
                    value={liquidPreferences()[control.key]}
                    min={0}
                    max={control.max}
                    step={1}
                    disabled={!liquidEnabled()}
                    onChange={(value) =>
                      setLiquidUiPreferences({ [control.key]: value })
                    }
                  />
                </div>
              )}
            </For>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
            <p class="text-[11px] text-muted">
              {liquidPreferences().mode === "system"
                ? "Following your device’s transparency preference."
                : "Saved in this browser."}
            </p>
            <Button variant="ghost" size="sm" onClick={resetLiquidUiPreferences}>
              Reset liquid UI
            </Button>
          </div>
        </div>
      </Show>

      <Show when={e.modal() === "help"}>
        <div class="my-4 border-y border-border-subtle py-1">
          <p class="m-0 flex justify-between px-1.5 py-2 text-[12px] text-foreground-soft">
            Add an effect
            <span class="font-mono text-[11px] text-muted">
              {addHint.text()}
            </span>
          </p>
          <p class="m-0 flex justify-between px-1.5 py-2 text-[12px] text-foreground-soft">
            Undo / Redo
            <span class="font-mono text-[11px] text-muted">
              {undoHint.text()} / {redoHint.text()}
            </span>
          </p>
          <p class="m-0 flex justify-between px-1.5 py-2 text-[12px] text-foreground-soft">
            Import images
            <span class="font-mono text-[11px] text-muted">
              {importHint.text()}
            </span>
          </p>
        </div>
        <p class="mt-4 mb-1 text-[11px] leading-[1.8] text-muted">
          Drag to pan and pinch or ⌘-scroll to zoom the canvas. Hover any pipe
          between images to insert an effect in between, or hover the right edge
          of a card to spawn a new branch.
        </p>
      </Show>
    </DialogShell>
  );
}
