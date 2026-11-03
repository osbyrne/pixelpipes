import { For, Show } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../icons";
import { definitions } from "../pipeline";
import { useEditor } from "../editor/context";
import { IconButton } from "./IconButton";

export function Pipeline() {
  const {
    steps,
    selected,
    imageUrl,
    preview,
    pipelineZoom,
    setSelected,
    setPipelineZoom,
    setModal,
    setQuery,
  } = useEditor();
  return (
    <section
      {...stylex.attrs(s.pipeline)}
      aria-label="Zoomable editing pipeline"
    >
      <div class="pipeline-heading">
        <div>
          <Icon name="pipeline" size={16} />
          <strong>Pipeline</strong>
          <span class="pill">{steps().length} edits</span>
        </div>
        <div>
          <span class="pipeline-hint">Your process, connected.</span>
          <IconButton
            name="minus"
            title="Zoom pipeline out"
            onClick={() => setPipelineZoom((z) => Math.max(45, z - 15))}
          />
          <span class="pipeline-percent">{pipelineZoom()}%</span>
          <IconButton
            name="plus"
            title="Zoom pipeline in"
            onClick={() => setPipelineZoom((z) => Math.min(150, z + 15))}
          />
          <IconButton
            name="fit"
            title="Fit pipeline"
            onClick={() =>
              setPipelineZoom(
                Math.min(
                  100,
                  Math.round((560 / ((steps().length + 2) * 142)) * 100),
                ),
              )
            }
          />
        </div>
      </div>
      <div
        class="node-scroll"
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            setPipelineZoom((z) =>
              Math.max(45, Math.min(150, z + (e.deltaY > 0 ? -10 : 10))),
            );
          }
        }}
      >
        <div class="node-track" style={{ zoom: pipelineZoom() / 100 }}>
          <button
            class={`pipeline-node source-node ${selected() === "source" ? "active" : ""}`}
            onClick={() => setSelected("source")}
          >
            <div class="node-title">
              <Icon name="image" size={13} />
              <span>Source</span>
              <small>01</small>
            </div>
            <img src={imageUrl()} alt="Original thumbnail" />
            <div class="node-caption">
              Original image
              <span class="node-port" />
            </div>
          </button>
          <For each={steps()}>
            {(step, i) => (
              <>
                <div class="connector">
                  <i />
                  <span />
                </div>
                <button
                  class={`pipeline-node ${selected() === step.id ? "active" : ""} ${!step.enabled ? "node-disabled" : ""}`}
                  onClick={() => setSelected(step.id)}
                >
                  <div class="node-title">
                    <Icon name={definitions[step.type].icon} size={13} />
                    <span>{step.name}</span>
                    <small>{String(i() + 2).padStart(2, "0")}</small>
                  </div>
                  <div class={`node-visual visual-${step.type}`}>
                    <Show when={step.type === "temperature"}>
                      <div class="temperature-spectrum" />
                      <span class="temp-visual-label">
                        COOL<span>WARM</span>
                      </span>
                    </Show>
                    <Show
                      when={
                        step.type === "exposure" || step.type === "contrast"
                      }
                    >
                      <svg viewBox="0 0 116 54">
                        <path
                          d={
                            step.type === "exposure"
                              ? "M0 48C25 48 31 26 44 29S65 2 76 14s15 22 40-10"
                              : "M0 52C25 52 26 49 40 39S65 10 80 7s24-3 36-4"
                          }
                          fill="none"
                          stroke={
                            step.type === "exposure" ? "#c4cfab" : "#b9c7e1"
                          }
                          stroke-width="1.5"
                        />
                        <path
                          d="M0 54H116M0 27H116M29 0V54M58 0V54M87 0V54"
                          stroke="#ffffff0c"
                          stroke-width="1"
                        />
                      </svg>
                    </Show>
                    <Show when={step.type === "grain"}>
                      <div class="grain-texture" />
                    </Show>
                    <Show when={step.type === "saturation"}>
                      <div class="saturation-spectrum" />
                    </Show>
                    <Show when={step.type === "vignette"}>
                      <div class="vignette-visual" />
                    </Show>
                  </div>
                  <div class="node-caption">
                    {step.type === "exposure"
                      ? `${step.value > 0 ? "+" : ""}${step.value.toFixed(2)} EV`
                      : step.type === "grain"
                        ? `${step.value}% amount`
                        : `${step.value > 0 ? "+" : ""}${step.value}`}
                    <span
                      class={`node-enabled ${!step.enabled ? "off" : ""}`}
                    />
                    <span class="node-port" />
                  </div>
                </button>
              </>
            )}
          </For>
          <div class="connector">
            <i />
            <span />
          </div>
          <button
            class={`pipeline-node output-node ${selected() === "output" ? "active" : ""}`}
            onClick={() => setSelected("output")}
          >
            <div class="node-title">
              <Icon name="layers" size={13} />
              <span>Output</span>
              <small>↗</small>
            </div>
            <img src={preview() || imageUrl()} alt="Final output thumbnail" />
            <div class="node-caption">
              Final image
              <span class="live-dot" />
            </div>
          </button>
          <div class="connector short">
            <i />
          </div>
          <button
            class="add-node"
            title="Add an editing step"
            onClick={() => {
              setQuery("");
              setModal("add");
            }}
          >
            <Icon name="plus" size={19} />
          </button>
        </div>
      </div>
      <div class="pipeline-bottom">
        <span>
          <Icon name="check" size={12} /> Non-destructive by nature
        </span>
        <span>
          Scroll to explore <span class="key">⌘</span> + scroll to zoom
        </span>
      </div>
    </section>
  );
}
