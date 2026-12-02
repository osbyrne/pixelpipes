import { For, Show, createMemo } from "solid-js";
import * as stylex from "@stylexjs/stylex";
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
import { styles as s } from "../styles";
import { Icon } from "../ui/Icon";
import { definitions, effectGroups } from "../effects";
import { effectPresentation } from "../ui/effect-presentation";
import { DialogShell } from "../ui/DialogShell";
import { useEditor } from "../editor/context";

const exportFormats = [
  { value: "image/png", label: "PNG — Lossless quality" },
  { value: "image/jpeg", label: "JPEG — Smaller file size" },
];

export function Dialogs() {
  const e = useEditor();
  const addHint = useShortcutHint("mod+k");
  const undoHint = useShortcutHint("mod+z");
  const redoHint = useShortcutHint("mod+shift+z");
  const importHint = useShortcutHint("mod+o");

  const copy = () => {
    const m = e.modal();
    if (m === "add")
      return ["Add an editing step", "A new possibility.", "Add an effect node to your shared recipe tree."];
    if (m === "export")
      return ["Export image", "Ready for the world.", `Export ${e.activeImage()?.filename ?? "image"} at full resolution.`];
    return ["Help and shortcuts", "Find your flow.", "One shared effect tree applied across every image in your session."];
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
        <div class="search-field">
          <Icon name="search" size={17} />
          <Input
            autofocus
            aria-label="Find an adjustment"
            placeholder={`Search ${Object.keys(definitions).length} effects…`}
            value={e.query()}
            onValueChange={(val) => e.setQuery(val)}
          />
        </div>
        <div class="operation-list operation-list-scroll">
          <Show
            when={filteredGroups().length > 0}
            fallback={<p>No matching adjustments. Try “blur”, “sobel”, or “exposure”.</p>}
          >
            <For each={filteredGroups()}>
              {(group) => (
                <div class="operation-group">
                  <div class="operation-group-label">{group.category}</div>
                  <For each={group.operations}>
                    {(type) => (
                      <button onClick={() => e.addEffect(type)}>
                        <span class={`step-icon ${type}`}>
                          <Icon name={effectPresentation[type].icon} />
                        </span>
                        <span>
                          {definitions[type].name}
                          <small>{effectPresentation[type].description}</small>
                        </span>
                        <Icon name="plus" size={16} />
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
        <img class="export-preview" src={e.exportPreviewUrl()} alt="Export preview" />
        <div class="export-details">
          <span>
            {e.activeImage()?.width ?? 0} × {e.activeImage()?.height ?? 0} px
          </span>
          <span>{e.exportSteps().filter((x) => x.enabled).length} active edits</span>
        </div>
        <Select
          items={exportFormats}
          value={e.exportFormat()}
          onValueChange={(next) => {
            if (next) e.setExportFormat(next);
          }}
        >
          <SelectLabel class="form-label">File format</SelectLabel>
          <SelectTrigger class="select-trigger">
            <SelectValue />
            <Icon name="down" size={14} />
          </SelectTrigger>
          <SelectContent class="select-content" sideOffset={6}>
            <For each={exportFormats}>
              {(format) => (
                <SelectItem class="select-item" value={format.value}>
                  <span>{format.label}</span>
                  <SelectItemIndicator class="select-indicator">
                    <Icon name="check" size={14} />
                  </SelectItemIndicator>
                </SelectItem>
              )}
            </For>
          </SelectContent>
        </Select>
        <button
          class="full-button"
          {...stylex.attrs(s.button, s.primary)}
          disabled={e.exporting()}
          onClick={() => void e.exportImage()}
        >
          <Icon name="download" size={17} />
          {e.exporting() ? "Preparing your image…" : "Download image"}
        </button>
      </Show>

      <Show when={e.modal() === "help"}>
        <div class="shortcuts">
          <p>
            Add an effect<span>{addHint.text()}</span>
          </p>
          <p>
            Undo / Redo
            <span>
              {undoHint.text()} / {redoHint.text()}
            </span>
          </p>
          <p>
            Import images<span>{importHint.text()}</span>
          </p>
        </div>
        <p class="privacy-note">
          Drag to pan and pinch or ⌘-scroll to zoom the canvas. Hover any pipe
          between images to insert an effect in between, or hover the right edge
          of a card to spawn a new branch.
        </p>
      </Show>
    </DialogShell>
  );
}
