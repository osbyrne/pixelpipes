import { For, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "@pixel/ui/Icon";
import { definitions, type Operation } from "@pixel/effects";
import { effectPresentation } from "@pixel/ui/effect-presentation";
import { DialogShell } from "@pixel/ui/DialogShell";
import { useEditor } from "../editor/context";
export function Dialogs() {
  const {
    steps,
    project,
    filename,
    dimensions,
    imageUrl,
    preview,
    modal,
    query,
    exportFormat,
    exporting,
    notify,
    persist,
    add,
    exportImage,
    setProject,
    setModal,
    setQuery,
    setExportFormat,
  } = useEditor();
  return (
    <Show when={modal()}>
      <DialogShell
        label={
          modal() === "add"
            ? "Add an editing step"
            : modal() === "export"
              ? "Export image"
              : modal() === "project"
                ? "Project settings"
                : "Help and shortcuts"
        }
        title={
          modal() === "add"
            ? "A new possibility."
            : modal() === "export"
              ? "Ready for the world."
              : modal() === "project"
                ? "Your workspace."
                : "Find your flow."
        }
        onClose={() => setModal(null)}
      >
          <Show when={modal() === "add"}>
            <p class="modal-subtitle">Add a step. See where it takes you.</p>
            <div class="search-field">
              <Icon name="search" size={17} />
              <input
                autofocus
                placeholder="Find an adjustment…"
                value={query()}
                onInput={(e) => setQuery(e.currentTarget.value)}
              />
            </div>
            <div class="operation-list">
              <For
                each={(Object.keys(definitions) as Operation[]).filter((k) =>
                  definitions[k].name
                    .toLowerCase()
                    .includes(query().toLowerCase()),
                )}
              >
                {(type) => (
                  <button onClick={() => add(type)}>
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
                    x.name.toLowerCase().includes(query().toLowerCase()),
                  )
                }
              >
                <p>No matching adjustments. Try “exposure” or “grain”.</p>
              </Show>
            </div>
          </Show>
          <Show when={modal() === "export"}>
            <p class="modal-subtitle">
              Export the final result for {filename()}.
            </p>
            <img
              class="export-preview"
              src={preview() || imageUrl()}
              alt="Export preview"
            />
            <div class="export-details">
              <span>
                {dimensions().width} × {dimensions().height} px
              </span>
              <span>
                {steps().filter((x) => x.enabled).length} active edits
              </span>
            </div>
            <label class="form-label" for="format">
              File format
            </label>
            <select
              id="format"
              value={exportFormat()}
              onChange={(e) => setExportFormat(e.currentTarget.value)}
            >
              <option value="image/png">PNG — Lossless quality</option>
              <option value="image/jpeg">JPEG — Smaller file size</option>
            </select>
            <button
              class="full-button"
              {...stylex.attrs(s.button, s.primary)}
              disabled={exporting()}
              onClick={exportImage}
            >
              <Icon name="download" size={17} />
              {exporting() ? "Preparing your image…" : "Download image"}
            </button>
          </Show>
          <Show when={modal() === "project"}>
            <p class="modal-subtitle">A home for your next idea.</p>
            <label class="form-label" for="project-name">
              Project name
            </label>
            <input
              id="project-name"
              class="text-input"
              value={project()}
              maxlength={50}
              onInput={(e) => setProject(e.currentTarget.value)}
            />
            <p class="privacy-note">
              Effects are saved in this browser. Images and rendered previews
              stay in local memory; reimport your images after a refresh.
            </p>
            <button
              class="full-button"
              {...stylex.attrs(s.button, s.primary)}
              onClick={() => {
                if (!project().trim()) {
                  notify("Give your project a name.");
                  return;
                }
                persist(steps());
                setModal(null);
              }}
            >
              Save project
              <Icon name="check" size={16} />
            </button>
          </Show>
          <Show when={modal() === "help"}>
            <p class="modal-subtitle">
              Every edit is a step. Every step is a possibility.
            </p>
            <div class="shortcuts">
              <p>
                Undo / Redo<span>⌘ Z / ⌘ ⇧ Z</span>
              </p>
              <p>
                Open an image<span>⌘ O</span>
              </p>
            </div>
            <p class="privacy-note">
              Adjust effects in the left column. Use the switch to bypass an
              effect, or the arrows to change its order. Drop multiple images
              into the grid to add columns. Select an image to export its final
              result.
            </p>
          </Show>
      </DialogShell>
    </Show>
  );
}
