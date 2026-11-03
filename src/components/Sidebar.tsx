import { For, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../icons";
import { definitions } from "../pipeline";
import { useEditor } from "../editor/context";

export function Sidebar() {
  const {
    steps,
    selected,
    filename,
    dimensions,
    imageUrl,
    tab,
    undoStack,
    notify,
    commit,
    toggle,
    openImport,
    setSelected,
    setModal,
    setQuery,
  } = useEditor();
  return (
    <aside {...stylex.attrs(s.sidebar)}>
      <div class="sidebar-heading">
        <span>
          {tab() === "pipeline"
            ? "Your pipeline"
            : tab() === "files"
              ? "Source images"
              : "Edit history"}
        </span>
        <span class="count">
          {tab() === "pipeline"
            ? steps().length + 2
            : tab() === "files"
              ? 1
              : undoStack().length}
        </span>
      </div>
      <Show when={tab() === "pipeline"}>
        <div class="sidebar-caption">Every edit. Always editable.</div>
        <div class="step-list">
          <button
            class={`step-row ${selected() === "source" ? "selected" : ""}`}
            onClick={() => setSelected("source")}
          >
            <span class="step-branch" />
            <span class="step-icon source-icon">
              <Icon name="image" size={17} />
            </span>
            <span class="step-text">
              Source image<small>Original · untouched</small>
            </span>
            <span class="step-number">01</span>
          </button>
          <For each={steps()}>
            {(step, i) => (
              <div
                class={`step-row ${selected() === step.id ? "selected" : ""} ${!step.enabled ? "disabled-step" : ""}`}
              >
                <button
                  class="step-select"
                  onClick={() => setSelected(step.id)}
                >
                  <span class="step-branch" />
                  <span class={`step-icon ${step.type}`}>
                    <Icon name={definitions[step.type].icon} size={17} />
                  </span>
                  <span class="step-text">
                    {step.name}
                    <small>
                      {step.type === "exposure"
                        ? `${step.value > 0 ? "+" : ""}${step.value.toFixed(2)} EV`
                        : step.type === "temperature"
                          ? `${step.value > 0 ? "+" : ""}${step.value} · ${step.value >= 0 ? "Warm" : "Cool"}`
                          : step.type === "grain"
                            ? `Amount · ${step.value}%`
                            : `${step.value > 0 ? "+" : ""}${step.value}`}
                    </small>
                  </span>
                </button>
                <button
                  class="step-eye"
                  title={step.enabled ? "Disable step" : "Enable step"}
                  onClick={() => toggle(step.id)}
                >
                  <Icon name="eye" size={14} />
                </button>
                <span class="step-number">
                  {String(i() + 2).padStart(2, "0")}
                </span>
              </div>
            )}
          </For>
          <button
            class={`step-row output-row ${selected() === "output" ? "selected" : ""}`}
            onClick={() => setSelected("output")}
          >
            <span class="step-branch" />
            <span class="step-icon output-icon">
              <Icon name="layers" size={17} />
            </span>
            <span class="step-text">
              Output<small>Ready when you are</small>
            </span>
            <span class="output-dot" />
          </button>
        </div>
        <button
          class="add-sidebar"
          onClick={() => {
            setQuery("");
            setModal("add");
          }}
        >
          <Icon name="plus" size={16} />
          Add a step<span>⌘ K</span>
        </button>
        <div class="sidebar-note">
          <span class="little-spark">✳</span>
          <p>
            A little change.
            <br />A whole new perspective.
          </p>
          <span>Your original is always safe.</span>
        </div>
      </Show>
      <Show when={tab() === "files"}>
        <div class="files-panel">
          <img src={imageUrl()} alt="Source image thumbnail" />
          <strong>{filename()}</strong>
          <span>
            {dimensions().width} × {dimensions().height} px
          </span>
          <button {...stylex.attrs(s.button)} onClick={() => openImport()}>
            <Icon name="plus" size={16} />
            Replace image
          </button>
        </div>
      </Show>
      <Show when={tab() === "history"}>
        <div class="history-panel">
          <p>Changes are saved for this session.</p>
          <For each={[...undoStack()].reverse()}>
            {(snapshot, i) => (
              <button
                onClick={() => {
                  commit(snapshot);
                  notify("Restored this version.");
                }}
              >
                <Icon name="history" size={16} />
                <span>
                  {snapshot.length} editing steps
                  <small>
                    {i() === 0 ? "Previous version" : `${i() + 1} changes ago`}
                  </small>
                </span>
                <Icon name="refresh" size={13} />
              </button>
            )}
          </For>
          <Show when={!undoStack().length}>
            <p>Make your first adjustment to start your history.</p>
          </Show>
        </div>
      </Show>
      <div class="sidebar-footer">
        <span class="local-dot" /> Local workspace
        <Icon name="down" size={12} />
      </div>
    </aside>
  );
}
