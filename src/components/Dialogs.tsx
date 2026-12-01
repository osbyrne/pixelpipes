import { For, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { Field, FieldLabel } from "@ui-sdk/solid/field";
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
import { definitions, type Operation } from "../effects";
import { effectPresentation } from "../ui/effect-presentation";
import { DialogShell } from "../ui/DialogShell";
import { useEditor } from "../editor/context";

const exportFormats = [
  { value: "image/png", label: "PNG — Lossless quality" },
  { value: "image/jpeg", label: "JPEG — Smaller file size" },
];

export function Dialogs() {
  const e = useEditor();
  const treeHint = useShortcutHint("mod+1");
  const pipesHint = useShortcutHint("mod+2");
  const addHint = useShortcutHint("mod+k");
  const undoHint = useShortcutHint("mod+z");
  const redoHint = useShortcutHint("mod+shift+z");
  const importHint = useShortcutHint("mod+o");

  const label = () =>
    e.modal() === "add"
      ? "Add an editing step"
      : e.modal() === "export"
        ? "Export image"
        : e.modal() === "project"
          ? "Project settings"
          : "Help and shortcuts";

  const title = () =>
    e.modal() === "add"
      ? "A new possibility."
      : e.modal() === "export"
        ? "Ready for the world."
        : e.modal() === "project"
          ? "Your workspace."
          : "Find your flow.";

  const subtitle = () =>
    e.modal() === "add"
      ? "Add an effect node to your shared recipe tree."
      : e.modal() === "export"
        ? `Export ${e.activeImage()?.filename ?? "image"} at full resolution.`
        : e.modal() === "project"
          ? "A home for your next idea."
          : "One shared effect tree applied across every image in your session.";

  return (
    <DialogShell
      open={e.modal() !== null}
      onOpenChange={(open) => {
        if (!open) e.setModal(null);
      }}
      label={label()}
      title={title()}
      subtitle={subtitle()}
    >
      <Show when={e.modal() === "add"}>
        <div class="search-field">
          <Icon name="search" size={17} />
          <Input
            autofocus
            aria-label="Find an adjustment"
            placeholder="Find an adjustment…"
            value={e.query()}
            onValueChange={(val) => e.setQuery(val)}
          />
        </div>
        <div class="operation-list">
          <For
            each={(Object.keys(definitions) as Operation[]).filter((k) =>
              definitions[k].name
                .toLowerCase()
                .includes(e.query().toLowerCase()),
            )}
          >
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
          <Show
            when={
              !Object.values(definitions).some((x) =>
                x.name.toLowerCase().includes(e.query().toLowerCase()),
              )
            }
          >
            <p>No matching adjustments. Try “exposure” or “grain”.</p>
          </Show>
        </div>
      </Show>

      <Show when={e.modal() === "export"}>
        <img
          class="export-preview"
          src={e.exportPreviewUrl()}
          alt="Export preview"
        />
        <div class="export-details">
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

      <Show when={e.modal() === "project"}>
        <Field>
          <FieldLabel class="form-label">Project name</FieldLabel>
          <Input
            class="text-input"
            value={e.document().name}
            maxlength={50}
            onValueChange={(val) => e.setProjectName(val)}
          />
        </Field>
        <p class="privacy-note">
          Your effect tree is saved in this browser. Images and rendered
          previews stay in local memory; reimport your images after a refresh.
        </p>
        <button
          class="full-button"
          {...stylex.attrs(s.button, s.primary)}
          onClick={() => {
            if (e.saveProjectName()) e.setModal(null);
          }}
        >
          Save project
          <Icon name="check" size={16} />
        </button>
      </Show>

      <Show when={e.modal() === "help"}>
        <div class="shortcuts">
          <p>
            Tree / Pipes view
            <span>
              {treeHint.text()} / {pipesHint.text()}
            </span>
          </p>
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
