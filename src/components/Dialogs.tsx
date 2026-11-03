import { For, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../icons";
import { definitions, type Operation } from "../pipeline";
import { useEditor } from "../editor/context";
import { IconButton } from "./IconButton";
export function Dialogs() {
  const {
    steps,
    project,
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
      <div
        {...stylex.attrs(s.modalBackdrop)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setModal(null);
        }}
      >
        <section
          {...stylex.attrs(s.modal)}
          role="dialog"
          aria-modal="true"
          aria-label={
            modal() === "add"
              ? "Add an editing step"
              : modal() === "export"
                ? "Export image"
                : modal() === "project"
                  ? "Project settings"
                  : "Help and shortcuts"
          }
        >
          <div class="modal-title">
            <h2>
              {modal() === "add"
                ? "A new possibility."
                : modal() === "export"
                  ? "Ready for the world."
                  : modal() === "project"
                    ? "Your workspace."
                    : "Find your flow."}
            </h2>
            <IconButton
              name="close"
              title="Close dialog"
              onClick={() => setModal(null)}
            />
          </div>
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
                      <Icon name={definitions[type].icon} />
                    </span>
                    <span>
                      {definitions[type].name}
                      <small>{definitions[type].description}</small>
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
              Your original stays safe. This one's yours to share.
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
              Edits are saved in this browser. Imported images stay on your
              device and need to be reimported after a refresh.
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
              <p>
                Compare with original<span>\</span>
              </p>
              <p>
                Zoom image<span>+ / −</span>
              </p>
              <p>
                Fit image<span>0</span>
              </p>
              <p>
                Zoom pipeline<span>⌘ + scroll</span>
              </p>
            </div>
            <p class="privacy-note">
              Select a step to adjust it. Use the eye to bypass it, or the
              arrows in Step properties to change the order. Drop an image onto
              the canvas to begin again.
            </p>
          </Show>
        </section>
      </div>
    </Show>
  );
}
