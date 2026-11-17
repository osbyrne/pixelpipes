import { For, Show, createMemo, createSignal } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { definitions, type Operation } from "@pixel/effects";
import { Icon } from "@pixel/ui/Icon";
import { IconButton } from "@pixel/ui/IconButton";
import { EffectSlider } from "@pixel/ui/EffectSlider";
import { effectPresentation } from "@pixel/ui/effect-presentation";
import { resolvePath, type EffectNode } from "../tree/model";
import { layoutTree, treeConnectors } from "../tree/layout";
import type { TreeEditor } from "../tree/create-tree-editor";

const styles = stylex.create({
  shell: {
    minHeight: "100dvh",
    display: "flex",
    flexDirection: "column",
    backgroundColor: "var(--px-bg)",
    color: "var(--px-gray-1000)",
  },
  header: {
    minHeight: 70,
    display: "flex",
    alignItems: "center",
    gap: 18,
    paddingInline: 22,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: "var(--px-border-subtle)",
    backgroundColor: "var(--px-bg)",
  },
  brand: {
    fontFamily: "var(--px-font)",
    fontSize: 19,
    fontWeight: 700,
    letterSpacing: "-.04em",
  },
  name: {
    minWidth: 150,
    maxWidth: 240,
    padding: "8px 10px",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--px-border-subtle)",
    borderRadius: 7,
    color: "var(--px-gray-1000)",
    backgroundColor: "var(--px-bg)",
  },
  spacer: { flex: 1 },
  action: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 36,
    padding: "0 12px",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--px-border)",
    borderRadius: 7,
    backgroundColor: "var(--px-gray-100)",
    color: "var(--px-gray-1000)",
    cursor: "pointer",
    ":hover": { backgroundColor: "var(--px-gray-300)" },
    ":disabled": { opacity: 0.45, cursor: "not-allowed" },
  },
  primary: {
    borderColor: "var(--px-gray-1000)",
    backgroundColor: "var(--px-gray-1000)",
    color: "var(--px-on-contrast)",
    fontWeight: 650,
    ":hover": { backgroundColor: "#ffffff" },
  },
  content: { display: "flex", minHeight: 0, flex: 1 },
  inspector: {
    width: 320,
    flexShrink: 0,
    overflowY: "auto",
    padding: 20,
    borderLeftWidth: 1,
    borderLeftStyle: "solid",
    borderLeftColor: "var(--px-border-subtle)",
    backgroundColor: "var(--px-bg)",
  },
});

const operations = Object.keys(definitions) as Operation[];

export function Pixeltree(props: { editor: TreeEditor }) {
  const editor = props.editor;
  let importInput: HTMLInputElement | undefined;
  let relinkInput: HTMLInputElement | undefined;
  let relinkSourceId = "";
  const [selectedOperation, setSelectedOperation] = createSignal<Operation>("exposure");
  const layout = createMemo(() => layoutTree(editor.document()));
  const connectors = createMemo(() =>
    treeConnectors(editor.document(), layout()),
  );
  const selectedEffect = createMemo(() => {
    const node = editor.selectedNode();
    return node?.kind === "effect" ? node : undefined;
  });
  const selectedSource = createMemo(() => {
    const node = editor.selectedNode();
    return node?.kind === "source" ? node : undefined;
  });
  const selectedPath = createMemo(() => {
    const node = editor.selectedNode();
    return node ? resolvePath(editor.document(), node.id) : null;
  });
  const selectedAsset = createMemo(() => {
    const path = selectedPath();
    return path ? editor.sourceAssets()[path.sourceId] : undefined;
  });
  const selectedRender = createMemo(() => {
    const node = selectedEffect();
    return node ? editor.renderResults()[node.id] : undefined;
  });

  const openRelink = (sourceId: string) => {
    relinkSourceId = sourceId;
    relinkInput?.click();
  };

  const sourceFor = (node: { sourceId: string }) =>
    editor.document().sources.find((source) => source.id === node.sourceId);

  const renderStatus = (node: EffectNode) => {
    const result = editor.renderResults()[node.id];
    return result?.status === "success"
      ? "Preview ready"
      : result?.status === "error"
        ? "Preview error"
        : "Rendering preview";
  };

  return (
    <div {...stylex.attrs(styles.shell)}>
      <input
        ref={(element) => (importInput = element)}
        hidden
        type="file"
        accept="image/*"
        multiple
        onChange={(event) => {
          void editor.importFiles(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <input
        ref={(element) => (relinkInput = element)}
        hidden
        type="file"
        accept="image/*"
        onChange={(event) => {
          void editor.relinkSource(relinkSourceId, event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      <header {...stylex.attrs(styles.header)}>
        <div {...stylex.attrs(styles.brand)}>pixeltree</div>
        <input
          {...stylex.attrs(styles.name)}
          aria-label="Project name"
          value={editor.document().name}
          onChange={(event) => editor.setName(event.currentTarget.value)}
        />
        <span {...stylex.attrs(styles.spacer)} />
        <IconButton
          name="undo"
          title="Undo tree edit"
          disabled={!editor.undoStack().length}
          onClick={editor.undo}
        />
        <IconButton
          name="redo"
          title="Redo tree edit"
          disabled={!editor.redoStack().length}
          onClick={editor.redo}
        />
        <button
          {...stylex.attrs(styles.action)}
          disabled={editor.importing()}
          onClick={() => importInput?.click()}
        >
          <Icon name="plus" size={16} />
          {editor.importing() ? "Importing…" : "Import images"}
        </button>
        <button
          {...stylex.attrs(styles.action, styles.primary)}
          disabled={!selectedAsset() || editor.exporting()}
          onClick={() => void editor.exportSelected()}
        >
          <Icon name="download" size={16} />
          {editor.exporting() ? "Exporting…" : "Export selected"}
        </button>
      </header>

      <div class="tree-layout">
        <main class="tree-workspace" aria-label="Image edit tree">
          <Show
            when={editor.document().sources.length}
            fallback={
              <div class="tree-empty">
                <span class="tree-empty-icon"><Icon name="layers" size={28} /></span>
                <h1>Every image can take a different path.</h1>
                <p>Import an image, then add effects to create branches and variations.</p>
                <button
                  {...stylex.attrs(styles.action, styles.primary)}
                  onClick={() => importInput?.click()}
                >
                  <Icon name="plus" size={16} /> Import images
                </button>
              </div>
            }
          >
            <div
              class="tree-stage"
              style={{ width: `${layout().width}px`, height: `${layout().height}px` }}
            >
              <svg
                class="tree-connectors"
                width={layout().width}
                height={layout().height}
                aria-hidden="true"
              >
                <For each={connectors()}>
                  {(line) => (
                    <path
                      d={`M ${line.x1} ${line.y1} C ${line.x1 + 54} ${line.y1}, ${line.x2 - 54} ${line.y2}, ${line.x2} ${line.y2}`}
                    />
                  )}
                </For>
              </svg>
              <For each={editor.nodes()}>
                {(node) => {
                  const position = () => layout().positions[node.id];
                  return (
                    <article
                      class={`tree-node-card ${node.kind} ${editor.selectedId() === node.id ? "selected" : ""}`}
                      style={{
                        left: `${position()?.x ?? 0}px`,
                        top: `${position()?.y ?? 0}px`,
                      }}
                    >
                      <Show
                        when={node.kind === "source"}
                        fallback={(() => {
                          const effect = node as EffectNode;
                          const result = editor.renderResults()[effect.id];
                          return (
                            <button
                              class="tree-node-select"
                              aria-label={`Select ${effect.step.name} variation`}
                              aria-pressed={editor.selectedId() === effect.id ? "true" : "false"}
                              onClick={() => { editor.setSelectedId(effect.id); }}
                            >
                              <div class="tree-thumbnail">
                                <Show
                                  when={result?.status === "success" && result.stages.length}
                                  fallback={
                                    <span class="thumbnail-status">
                                      {result?.status === "error"
                                        ? "Preview unavailable"
                                        : "Rendering…"}
                                    </span>
                                  }
                                >
                                  <img
                                    src={result!.stages.at(-1)!.url}
                                    alt={`${effect.step.name} preview`}
                                  />
                                </Show>
                              </div>
                              <div class="tree-card-copy">
                                <strong>{effect.step.name}</strong>
                                <span>
                                  {effect.step.enabled
                                    ? `${effect.step.value > 0 ? "+" : ""}${effect.step.value} ${definitions[effect.step.type].unit}`
                                    : "Bypassed"}
                                </span>
                                <small>{renderStatus(effect)}</small>
                              </div>
                            </button>
                          );
                        })()}
                      >
                        {(() => {
                          const sourceNode = node as Extract<typeof node, { kind: "source" }>;
                          return <>
                          <button
                            class="tree-node-select"
                            aria-label={`Select source ${sourceFor(sourceNode)?.filename ?? "image"}`}
                            aria-pressed={editor.selectedId() === sourceNode.id ? "true" : "false"}
                            onClick={() => { editor.setSelectedId(sourceNode.id); }}
                          >
                            <div class="tree-thumbnail">
                              <Show
                                when={editor.sourceAssets()[sourceNode.sourceId]}
                                fallback={<span class="thumbnail-status">Missing source</span>}
                              >
                                {(asset) => (
                                  <img src={asset().url} alt={`${asset().filename} source`} />
                                )}
                              </Show>
                            </div>
                            <div class="tree-card-copy">
                              <strong>{sourceFor(sourceNode)?.filename ?? "Source image"}</strong>
                              <span>Original image</span>
                              <small>
                                {editor.sourceAssets()[sourceNode.sourceId]
                                  ? `${editor.sourceAssets()[sourceNode.sourceId].width} × ${editor.sourceAssets()[sourceNode.sourceId].height}`
                                  : "Relink required"}
                              </small>
                            </div>
                          </button>
                          <button
                            class="tree-remove-source"
                            aria-label={`Remove source ${sourceFor(sourceNode)?.filename ?? "image"}`}
                            title="Remove this source and its branches"
                            onClick={() => editor.removeSourceAsset(sourceNode.sourceId)}
                          >
                            <Icon name="trash" size={15} />
                          </button>
                          </>;
                        })()}
                      </Show>
                    </article>
                  );
                }}
              </For>
            </div>
          </Show>
        </main>

        <aside class="tree-inspector">
          <div class="tree-inspector-heading">
            <span>Selected node</span>
            <span class="node-kind">
              {selectedEffect() ? "EFFECT" : selectedSource() ? "SOURCE" : ""}
            </span>
          </div>
          <Show when={selectedEffect()} fallback={
            <Show when={selectedSource()} fallback={<p class="inspector-empty">Select a source or effect node to inspect it.</p>}>
              {(source) => {
                const record = () => sourceFor(source());
                const asset = () => editor.sourceAssets()[source().sourceId];
                return (
                  <div class="source-inspector">
                    <h2>{record()?.filename ?? "Source image"}</h2>
                    <p>{asset() ? `${asset()!.width} × ${asset()!.height} px` : "This image needs to be relinked."}</p>
                    <Show when={asset()} fallback={<div class="missing-source">Image file not found after reload.</div>}>
                      {(liveAsset) => <img src={liveAsset().url} alt={`${liveAsset().filename} source`} />}
                    </Show>
                    <button class="inspector-button" onClick={() => openRelink(source().sourceId)}>
                      <Icon name="refresh" size={15} /> Relink image
                    </button>
                    <button class="inspector-button danger" onClick={() => editor.removeSourceAsset(source().sourceId)}>
                      Remove source and branches
                    </button>
                    <div class="child-effect-control">
                      <label for="child-operation">Add child effect</label>
                      <select
                        id="child-operation"
                        value={selectedOperation()}
                        onChange={(event) => setSelectedOperation(event.currentTarget.value as Operation)}
                      >
                        <For each={operations}>
                          {(operation) => <option value={operation}>{definitions[operation].name}</option>}
                        </For>
                      </select>
                      <button class="inspector-button primary" onClick={() => editor.addChild(selectedOperation())}>
                        <Icon name="plus" size={15} /> Add child effect
                      </button>
                    </div>
                  </div>
                );
              }}
            </Show>
          }>
            {(effect) => {
              const definition = () => definitions[effect().step.type];
              const presentation = () => effectPresentation[effect().step.type];
              const result = () => editor.renderResults()[effect().id];
              return (
                <div class="effect-inspector">
                  <div class="effect-inspector-title">
                    <span class={`step-icon ${effect().step.type}`}>
                      <Icon name={presentation().icon} size={20} />
                    </span>
                    <div>
                      <h2>{effect().step.name}</h2>
                      <p>{presentation().description}</p>
                    </div>
                  </div>
                  <div class="render-state" role="status">
                    <span class={`status-dot ${result()?.status ?? "pending"}`} />
                    {result()?.status === "success"
                      ? "Preview ready"
                      : result()?.status === "error"
                        ? result()?.error?.message
                        : "Rendering preview…"}
                  </div>
                  <label class="switch-row">
                    <span>Enable effect</span>
                    <input
                      type="checkbox"
                      checked={effect().step.enabled}
                      onChange={(event) => editor.updateSelected({ enabled: event.currentTarget.checked })}
                    />
                  </label>
                  <div class="slider-heading">
                    <label for="effect-value">{definition().name}</label>
                    <output for="effect-value">
                      {effect().step.value > 0 ? "+" : ""}{effect().step.value}{definition().unit ? ` ${definition().unit}` : ""}
                    </output>
                  </div>
                  <EffectSlider
                    id="effect-value"
                    class="effect-slider"
                    label={`${definition().name} amount`}
                    min={definition().min}
                    max={definition().max}
                    step={effect().step.type === "exposure" ? 0.05 : 1}
                    value={effect().step.value}
                    onEditStart={editor.checkpoint}
                    onEditEnd={editor.endGesture}
                    onChange={(value) => editor.updateSelected({ value })}
                  />
                  <p class="range-caption">{definition().min}{definition().unit} <span>{definition().max}{definition().unit}</span></p>
                  <div class="child-effect-control">
                    <label for="child-operation">Add child effect</label>
                    <select
                      id="child-operation"
                      value={selectedOperation()}
                      onChange={(event) => setSelectedOperation(event.currentTarget.value as Operation)}
                    >
                      <For each={operations}>
                        {(operation) => <option value={operation}>{definitions[operation].name}</option>}
                      </For>
                    </select>
                    <button class="inspector-button primary" onClick={() => editor.addChild(selectedOperation())}>
                      <Icon name="plus" size={15} /> Add child effect
                    </button>
                  </div>
                  <button class="inspector-button" onClick={editor.duplicate}>
                    <Icon name="split" size={15} /> Duplicate variation
                  </button>
                  <button class="inspector-button danger" onClick={editor.removeBranch}>
                    <Icon name="trash" size={15} /> Delete branch
                  </button>
                </div>
              );
            }}
          </Show>
        </aside>
      </div>
      <Show when={editor.toast()}>
        <div class="tree-toast" role="status">
          <Icon name="check" size={16} /> {editor.toast()}
        </div>
      </Show>
    </div>
  );
}
