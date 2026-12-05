import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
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
import { IconButton } from "../ui/IconButton";
import { Button } from "../ui/Button";
import { GlassSwitch } from "../ui/Switch";
import { EffectSlider } from "../ui/EffectSlider";
import {
  DEFAULT_EXPORT_CONFIG,
  definitions,
  effectGroups,
} from "../effects";
import { resolveExportFilename } from "../runtime";
import { getLeaves, type RecipeDocument } from "../model/recipe-tree";
import { serializePipelineJson } from "../storage";
import { effectPresentation } from "../ui/effect-presentation";
import { DialogShell } from "../ui/DialogShell";
import { useEditor } from "../editor/context";
import {
  resetLiquidUiPreferences,
  setLiquidUiPreferences,
  useLiquidUiEnabled,
  useLiquidUiPreferences,
} from "../lib/liquid-ui";
import { pwa } from "../lib/pwa";

function summarizePipeline(doc: RecipeDocument): string {
  const count = doc.nodes.length;
  if (count === 0) return "No effects yet";
  const branches = getLeaves(doc).length;
  const effectLabel = count === 1 ? "1 effect" : `${count} effects`;
  if (branches <= 1) return effectLabel;
  return `${effectLabel} · ${branches} branches`;
}

function formatSavedTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const exportFormats = [
  { value: "image/png", label: "PNG — Lossless quality" },
  { value: "image/jpeg", label: "JPEG — Smaller file size" },
  { value: "image/webp", label: "WebP — Modern web format" },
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
  const pasteHint = useShortcutHint("mod+v");
  const pipelinesHint = useShortcutHint("mod+s");

  const [pipelineName, setPipelineName] = createSignal(e.document().name);
  const [showJsonEditor, setShowJsonEditor] = createSignal(false);
  const [jsonDraft, setJsonDraft] = createSignal("");
  let jsonFileInput: HTMLInputElement | undefined;
  let addSearchInput: HTMLInputElement | undefined;

  createEffect(
    () => e.modal(),
    (currentModal) => {
      if (currentModal === "pipelines") {
        setPipelineName(e.document().name);
        setShowJsonEditor(false);
        setJsonDraft(serializePipelineJson(e.document()));
      }
      if (currentModal === "add") {
        requestAnimationFrame(() => addSearchInput?.focus());
      }
    },
  );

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
    if (m === "pipelines") {
      return [
        "Save and load pipelines",
        "Pipelines.",
        "Save your effect tree as JSON in this browser, or load a saved pipeline onto your images.",
      ];
    }
    if (m === "settings") {
      return [
        "Liquid UI settings",
        "Liquid UI.",
        "Tune the glass across floating islands, controls, menus, and dialogs. Changes apply immediately.",
      ];
    }
    if (m === "install") {
      return [
        "Install Pixelpipes",
        "Install app.",
        "Run Pixelpipes in its own window with offline access and local storage.",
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
      initialFocus={e.modal() === "add" ? "[data-add-effect-search]" : undefined}
    >
      <Show when={e.modal() === "add"}>
        <div class="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 py-2.5 text-muted transition-[border-color,box-shadow] duration-150 focus-within:border-foreground focus-within:shadow-[0_0_0_2px_color-mix(in_srgb,var(--foreground)_16%,transparent)] liquid:rounded-[14px] liquid:glass-input liquid:focus-within:border-glass-edge-strong">
          <Icon name="search" size={17} />
          <Input
            ref={(el) => (addSearchInput = el)}
            data-add-effect-search=""
            autofocus
            aria-label="Find an adjustment"
            class="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted focus-visible:outline-none"
            placeholder={`Search ${Object.keys(definitions).length} effects…`}
            value={e.query()}
            onValueChange={(val) => e.setQuery(val)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                const first = filteredGroups()[0]?.operations[0];
                if (first) {
                  event.preventDefault();
                  e.addEffect(first);
                }
              }
            }}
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
        <div class="flex max-h-[220px] w-full items-center justify-center bg-sunken">
          <img
            class="transparency-grid block max-h-[220px] max-w-full object-contain"
            src={e.exportPreviewUrl()}
            alt="Export preview"
          />
        </div>
        <div class="flex justify-between pt-3 pb-4 text-[10px] text-muted tabular-nums">
          <span>
            {e.exportPreviewRender()?.logicalWidth ??
              e.activeImage()?.width ??
              0}{" "}
            ×{" "}
            {e.exportPreviewRender()?.logicalHeight ??
              e.activeImage()?.height ??
              0}{" "}
            px
            {e.exportPreviewRender()?.resolutionDpi
              ? ` · ${Math.round(e.exportPreviewRender()!.resolutionDpi!)} ppi`
              : ""}
          </span>
          <span>
            {e.exportSteps().filter((x) => x.enabled).length} active edits
          </span>
        </div>
        <Show
          when={e.activeExportStep()}
          fallback={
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
          }
        >
          {(exportNode) => {
            const cfg = () =>
              exportNode().step.exportConfig ?? DEFAULT_EXPORT_CONFIG;
            const resolvedName = () =>
              resolveExportFilename(cfg(), {
                sourceFilename: e.activeImage()?.filename ?? "image.png",
                pipelineName: e.document().name,
                width:
                  e.exportPreviewRender()?.logicalWidth ??
                  e.activeImage()?.width,
                height:
                  e.exportPreviewRender()?.logicalHeight ??
                  e.activeImage()?.height,
              });
            return (
              <div class="rounded-2xl border border-border bg-surface/60 px-3.5 py-3 text-[11px] text-foreground-soft liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)]">
                <div class="font-medium text-foreground">
                  Using Export step config
                </div>
                <div class="mt-1 font-mono text-[11px] text-foreground-soft">
                  {resolvedName()}
                </div>
                <div class="mt-1 text-[10px] text-muted">
                  {cfg().format === "image/png"
                    ? `PNG · Compression ${cfg().compressionLevel} · Transparency ${cfg().pngTransparency ? "on" : "off"}`
                    : `${cfg().format === "image/jpeg" ? "JPEG" : "WebP"} · Quality ${cfg().quality}%`}
                </div>
              </div>
            );
          }}
        </Show>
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
        <Show when={e.exportNodes().length > 0 && (e.exportNodes().length > 1 || e.images().length > 1)}>
          <Button
            variant="secondary"
            size="md"
            class="mt-2 w-full"
            disabled={e.exporting()}
            onClick={() => void e.exportAllExportNodes()}
          >
            <Icon name="export" size={15} />
            Run all export steps ({e.exportNodes().length * e.images().length}{" "}
            files)
          </Button>
        </Show>
      </Show>

      <Show when={e.modal() === "pipelines"}>
        <div class="space-y-5">
          <form
            class="space-y-2.5"
            onSubmit={(event) => {
              event.preventDefault();
              const result = e.savePipeline(pipelineName());
              setPipelineName(result.entry.name);
              if (showJsonEditor()) {
                setJsonDraft(serializePipelineJson(e.document()));
              }
            }}
          >
            <div class="flex items-center justify-between text-[11px]">
              <label
                for="pipeline-name-input"
                class="font-medium text-foreground-soft"
              >
                Current pipeline
              </label>
              <span class="text-muted tabular-nums">
                {summarizePipeline(e.document())}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <div class="flex min-w-0 flex-1 items-center rounded-xl border border-border bg-background px-3 py-2 text-muted transition-[border-color,box-shadow] duration-150 focus-within:border-foreground focus-within:shadow-[0_0_0_2px_color-mix(in_srgb,var(--foreground)_16%,transparent)] liquid:rounded-[14px] liquid:glass-input liquid:focus-within:border-glass-edge-strong">
                <Input
                  id="pipeline-name-input"
                  autofocus
                  aria-label="Pipeline name"
                  class="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted focus-visible:outline-none"
                  placeholder="Pipeline name…"
                  value={pipelineName()}
                  onValueChange={(val) => setPipelineName(val)}
                />
              </div>
              <Button type="submit" variant="primary" size="md">
                <Icon name="save" size={15} />
                Save
              </Button>
            </div>
          </form>

          <div class="flex flex-wrap items-center gap-1.5">
            <input
              ref={(el) => (jsonFileInput = el)}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                void file.text().then((text) => {
                  e.importPipelineJson(text);
                });
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => e.exportPipelineJson()}
            >
              <Icon name="download" size={14} />
              Export JSON
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => jsonFileInput?.click()}
            >
              <Icon name="upload" size={14} />
              Import JSON
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const next = !showJsonEditor();
                if (next) setJsonDraft(serializePipelineJson(e.document()));
                setShowJsonEditor(next);
              }}
            >
              <Icon name="code" size={14} />
              {showJsonEditor() ? "Hide JSON" : "Edit JSON"}
            </Button>
          </div>

          <Show when={showJsonEditor()}>
            <div class="space-y-2 rounded-2xl border border-border bg-surface/60 p-3 liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)]">
              <textarea
                aria-label="Pipeline JSON"
                rows={7}
                spellcheck={false}
                class="w-full resize-y rounded-xl border border-border bg-background p-2.5 font-mono text-[11px] leading-relaxed text-foreground outline-none focus:border-foreground liquid:glass-input"
                value={jsonDraft()}
                onInput={(event) => setJsonDraft(event.currentTarget.value)}
              />
              <div class="flex items-center justify-end gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.clipboard) {
                      void navigator.clipboard
                        .writeText(jsonDraft())
                        .then(() => e.notify("Pipeline JSON copied."))
                        .catch(() => e.notify("Could not copy JSON."));
                    }
                  }}
                >
                  Copy JSON
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    e.importPipelineJson(jsonDraft());
                  }}
                >
                  Load JSON
                </Button>
              </div>
            </div>
          </Show>

          <div class="border-t border-border-subtle pt-4">
            <div class="mb-2.5 flex items-center justify-between">
              <span class="text-[11px] font-medium text-foreground-soft">
                Saved in this browser
              </span>
              <span class="text-[10px] text-muted tabular-nums">
                {e.savedPipelines().length}{" "}
                {e.savedPipelines().length === 1 ? "pipeline" : "pipelines"}
              </span>
            </div>

            <Show
              when={e.savedPipelines().length > 0}
              fallback={
                <p class="m-0 rounded-2xl border border-dashed border-border px-3.5 py-4 text-center text-[11px] leading-relaxed text-muted">
                  No saved pipelines yet. Name your current effect tree and
                  click Save to store it as JSON in this browser.
                </p>
              }
            >
              <div class="flex max-h-[240px] flex-col gap-1.5 overflow-y-auto pr-1">
                <For each={e.savedPipelines()}>
                  {(entry) => (
                    <div
                      data-saved-pipeline={entry.name}
                      class="flex items-center gap-2 rounded-2xl border border-border bg-surface/60 px-3 py-2.5 liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)]"
                    >
                      <div class="min-w-0 flex-1">
                        <div class="truncate text-[12px] font-medium text-foreground">
                          {entry.name}
                        </div>
                        <div class="mt-0.5 truncate text-[10px] text-muted tabular-nums">
                          {summarizePipeline(entry.document)}
                          {formatSavedTime(entry.savedAt)
                            ? ` · ${formatSavedTime(entry.savedAt)}`
                            : ""}
                        </div>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Load pipeline ${entry.name}`}
                        onClick={() => e.loadSavedPipeline(entry.id)}
                      >
                        Load
                      </Button>
                      <IconButton
                        name="download"
                        size={14}
                        title={`Download ${entry.name} JSON`}
                        onClick={() => e.exportPipelineJson(entry.document)}
                      />
                      <IconButton
                        name="trash"
                        size={14}
                        title={`Delete pipeline ${entry.name}`}
                        onClick={() => e.deleteSavedPipeline(entry.id)}
                      />
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        </div>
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
          <p class="m-0 flex justify-between px-1.5 py-2 text-[12px] text-foreground-soft">
            Paste images
            <span class="font-mono text-[11px] text-muted">
              {pasteHint.text()}
            </span>
          </p>
          <p class="m-0 flex justify-between px-1.5 py-2 text-[12px] text-foreground-soft">
            Save / load pipeline
            <span class="font-mono text-[11px] text-muted">
              {pipelinesHint.text()}
            </span>
          </p>
        </div>
        <p class="mt-4 mb-1 text-[11px] leading-[1.8] text-muted">
          Drag to pan and pinch or ⌘-scroll to zoom the canvas. Hover any pipe
          between images to insert an effect in between, or hover the right edge
          of a card to spawn a new branch.
        </p>
        <div class="mt-4 flex items-center justify-between gap-3 border-t border-border-subtle pt-4">
          <div class="min-w-0">
            <div class="text-[12px] font-medium text-foreground">
              {pwa.isInstalled() ? "Installed app" : "Install as app"}
            </div>
            <p class="mt-0.5 text-[11px] text-muted">
              {pwa.isInstalled()
                ? "Running in standalone mode with offline support."
                : "Use Pixelpipes in its own window, even offline."}
            </p>
          </div>
          <Show when={!pwa.isInstalled()}>
            <Button
              variant="secondary"
              size="sm"
              disabled={pwa.isInstalling()}
              onClick={() => {
                if (pwa.canPromptInstall()) {
                  void pwa.promptInstall().then((outcome) => {
                    if (outcome === "accepted") e.setModal(null);
                  });
                } else {
                  e.setModal("install");
                }
              }}
            >
              <Icon name="install" size={14} />
              {pwa.isInstalling() ? "Installing…" : "Install"}
            </Button>
          </Show>
        </div>
      </Show>

      <Show when={e.modal() === "install"}>
        <div class="space-y-4">
          <div class="flex items-center gap-3.5 rounded-2xl border border-border bg-surface/60 p-3.5 liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)]">
            <img
              src="/icons/icon-192.png"
              alt="Pixelpipes icon"
              width={44}
              height={44}
              class="size-11 shrink-0 rounded-xl bg-background object-contain p-1"
            />
            <div class="min-w-0">
              <div class="text-[13px] font-medium text-foreground">
                Pixelpipes
              </div>
              <p class="mt-0.5 text-[11px] text-muted">
                Offline-ready · Non-destructive batch &amp; tree image editor
              </p>
            </div>
          </div>

          <Show
            when={!pwa.isInstalled()}
            fallback={
              <p class="m-0 rounded-2xl border border-border bg-surface/50 px-3.5 py-3 text-[12px] text-foreground-soft">
                Pixelpipes is already installed on this device.
              </p>
            }
          >
            <Show
              when={pwa.canPromptInstall()}
              fallback={
                <div class="space-y-2.5 rounded-2xl border border-border bg-surface/50 p-3.5 text-[12px] leading-relaxed text-foreground-soft liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)]">
                  <Show when={pwa.platform === "ios-safari"}>
                    <p class="m-0 font-medium text-foreground">
                      Add to Home Screen in Safari
                    </p>
                    <ol class="m-0 list-decimal space-y-1.5 pl-4 text-[11px] text-muted">
                      <li>
                        Tap the <strong class="text-foreground">Share</strong>{" "}
                        button in Safari’s toolbar.
                      </li>
                      <li>
                        Scroll down and choose{" "}
                        <strong class="text-foreground">
                          Add to Home Screen
                        </strong>
                        , then tap <strong class="text-foreground">Add</strong>.
                      </li>
                    </ol>
                  </Show>
                  <Show when={pwa.platform === "macos-safari"}>
                    <p class="m-0 font-medium text-foreground">
                      Add to Dock in Safari
                    </p>
                    <ol class="m-0 list-decimal space-y-1.5 pl-4 text-[11px] text-muted">
                      <li>
                        Choose{" "}
                        <strong class="text-foreground">
                          File → Add to Dock…
                        </strong>{" "}
                        in Safari’s menu bar.
                      </li>
                      <li>
                        Click <strong class="text-foreground">Add</strong> to
                        launch Pixelpipes from your Dock.
                      </li>
                    </ol>
                  </Show>
                  <Show when={pwa.platform === "browser"}>
                    <p class="m-0 font-medium text-foreground">
                      Install from your browser
                    </p>
                    <ol class="m-0 list-decimal space-y-1.5 pl-4 text-[11px] text-muted">
                      <li>
                        Click the{" "}
                        <strong class="text-foreground">Install</strong> icon in
                        the address bar, or open your browser menu and choose{" "}
                        <strong class="text-foreground">
                          Install Pixelpipes
                        </strong>
                        .
                      </li>
                      <li>
                        Confirm to open Pixelpipes in a standalone app window.
                      </li>
                    </ol>
                  </Show>
                </div>
              }
            >
              <Button
                variant="primary"
                size="lg"
                class="w-full"
                disabled={pwa.isInstalling()}
                onClick={() => {
                  void pwa.promptInstall().then((outcome) => {
                    if (outcome === "accepted") e.setModal(null);
                  });
                }}
              >
                <Icon name="install" size={17} />
                {pwa.isInstalling() ? "Installing…" : "Install Pixelpipes"}
              </Button>
            </Show>
          </Show>
        </div>
      </Show>
    </DialogShell>
  );
}
