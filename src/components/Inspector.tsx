import { For, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../icons";
import { useEditor } from "../editor/context";
import { IconButton } from "./IconButton";

export function Inspector() {
  const {
    steps,
    selected,
    dimensions,
    imageUrl,
    preview,
    histogram,
    current,
    definition,
    notify,
    update,
    toggle,
    remove,
    move,
    openImport,
    checkpoint,
    setModal,
  } = useEditor();
  return (
    <aside {...stylex.attrs(s.inspector)}>
      <div class="inspector-heading">
        <span>Step properties</span>
        <IconButton
          name="settings"
          title="Workspace settings"
          onClick={() => setModal("project")}
        />
      </div>
      <Show
        when={current()}
        fallback={
          <div class="source-properties">
            <span class="large-step-icon">
              <Icon
                name={selected() === "source" ? "image" : "layers"}
                size={24}
              />
            </span>
            <h2>{selected() === "source" ? "Source image" : "Final output"}</h2>
            <p>
              {selected() === "source"
                ? "Where every possibility begins. Your original image stays untouched."
                : "All your edits, brought together. Export your image when it feels right."}
            </p>
            <img
              src={
                selected() === "source" ? imageUrl() : preview() || imageUrl()
              }
              alt="Image properties preview"
            />
            <div class="info-row">
              <span>Dimensions</span>
              <span>
                {dimensions().width} × {dimensions().height}
              </span>
            </div>
            <button
              {...stylex.attrs(s.button, s.primary)}
              onClick={() =>
                selected() === "source" ? openImport() : setModal("export")
              }
            >
              {selected() === "source" ? "Replace image" : "Export image"}
              <Icon name="arrow" size={15} />
            </button>
          </div>
        }
      >
        <div class="property-intro">
          <div class={`large-step-icon ${current()?.type}`}>
            <Icon name={definition().icon} size={23} />
          </div>
          <div>
            <h1>{current()?.name}</h1>
            <span>COLOR ADJUSTMENT</span>
          </div>
          <button
            class={`switch ${current()?.enabled ? "on" : ""}`}
            role="switch"
            aria-checked={current()?.enabled ? "true" : "false"}
            aria-label="Enable selected step"
            onClick={() => toggle(selected())}
          >
            <i />
          </button>
        </div>
        <p class="property-description">{definition().description}</p>
        <div class="inspector-tabs">
          <button class="active">Adjustments</button>
          <button
            onClick={() =>
              notify(
                "Tip: drag the slider for precise control. Every step can be reordered or disabled.",
              )
            }
          >
            About this step
            <Icon name="arrow" size={12} />
          </button>
        </div>
        <div class="adjustment-body">
          <div class="control-heading">
            <label for="step-value">
              {current()?.type === "temperature"
                ? "Temperature"
                : current()?.type === "grain"
                  ? "Amount"
                  : current()?.name}
            </label>
            <span class="value-badge">
              {(current()?.value || 0) > 0 ? "+" : ""}
              {current()?.value}
              {definition().unit && ` ${definition().unit}`}
            </span>
          </div>
          <input
            id="step-value"
            class={`adjustment-range ${current()?.type === "temperature" ? "warm-range" : ""}`}
            type="range"
            min={definition().min}
            max={definition().max}
            step={current()?.type === "exposure" ? 0.05 : 1}
            value={current()?.value || 0}
            onPointerDown={checkpoint}
            onInput={(e) => update(Number(e.currentTarget.value), false)}
            onKeyDown={(e) => {
              if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
                checkpoint();
            }}
          />
          <div class="range-labels">
            <span>
              {current()?.type === "temperature" ? "Cool" : definition().min}
            </span>
            <span>
              {current()?.type === "temperature" ? "Warm" : definition().max}
            </span>
          </div>
          <Show when={current()?.type === "temperature"}>
            <div class="tint-control">
              <div class="control-heading">
                <label for="tint-value">Warmth preset</label>
                <span class="value-badge">Custom</span>
              </div>
              <div class="preset-row">
                <button onClick={() => update(-25)}>Cool</button>
                <button onClick={() => update(0)}>Neutral</button>
                <button
                  class={(current()?.value || 0) > 0 ? "active" : ""}
                  onClick={() => update(25)}
                >
                  Golden
                </button>
              </div>
            </div>
          </Show>
          <div class="blend-control">
            <div class="control-heading">
              <label>Blend mode</label>
            </div>
            <div class="blend-value">
              Normal<span>100%</span>
            </div>
          </div>
          <button class="reset-button" onClick={() => update(0)}>
            <Icon name="refresh" size={13} />
            Reset adjustment
          </button>
        </div>
        <div class="histogram-section">
          <div class="section-label">
            Histogram
            <Icon name="down" size={12} />
          </div>
          <div class="histogram">
            <svg viewBox="0 0 240 75" preserveAspectRatio="none">
              <For each={histogram()}>
                {(path, i) => (
                  <path
                    d={path}
                    fill={["#cf735d", "#c9cd82", "#8ab9cd"][i()]}
                    opacity=".5"
                  />
                )}
              </For>
            </svg>
          </div>
          <div class="histogram-scale">
            <span>0</span>
            <span>128</span>
            <span>255</span>
          </div>
          <span class="histogram-note">Live distribution · RGB channels</span>
        </div>
        <div class="step-actions">
          <span>
            STEP{" "}
            {String(steps().findIndex((x) => x.id === selected()) + 2).padStart(
              2,
              "0",
            )}{" "}
            OF {String(steps().length + 2).padStart(2, "0")}
          </span>
          <div>
            <IconButton
              name="up"
              title="Move step earlier"
              onClick={() => move(-1)}
            />
            <IconButton
              name="down"
              title="Move step later"
              onClick={() => move(1)}
            />
            <IconButton
              name="trash"
              title="Delete selected step"
              onClick={remove}
            />
          </div>
        </div>
      </Show>
      <div class="inspector-bottom">
        <Icon name="layers" size={16} />
        <p>
          Make it yours.
          <br />
          <span>You can always go back.</span>
        </p>
      </div>
    </aside>
  );
}
