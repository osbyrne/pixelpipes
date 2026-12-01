import { For, Show } from "solid-js";
import { Icon } from "../../ui/Icon";
import { useEditor } from "../../editor/context";
import { ROOT_NODE_ID } from "../../model/recipe-tree";
import {
  EffectPickerMenu,
  createEffectPickerController,
} from "../EffectPickerPopover";
import { EffectControl } from "./EffectControl";
import { OriginalImageCell } from "./OriginalImageCell";
import { RenderedImageCell } from "./RenderedImageCell";

export function PipelineTable() {
  const e = useEditor();
  const picker = createEffectPickerController();

  const openInsertPicker = (
    event: MouseEvent,
    parentId: string,
    childId: string,
    childName: string,
  ) => {
    event.stopPropagation();
    void picker.open({
      anchor: event.currentTarget as HTMLElement,
      payload: {
        title: "Insert effect",
        subtitle: `Place before ${childName}`,
        onSelect: (operation) => {
          e.insertBetween(parentId, childId, operation);
        },
      },
    });
  };

  const openAppendPicker = (event: MouseEvent) => {
    event.stopPropagation();
    const parentId = e.activeBranchId() ?? ROOT_NODE_ID;
    void picker.open({
      anchor: event.currentTarget as HTMLElement,
      payload: {
        title: "Add effect",
        subtitle:
          parentId === ROOT_NODE_ID
            ? "Start your effect pipeline"
            : "Append to the end of this branch",
        onSelect: (operation) => {
          e.addEffect(operation, parentId);
        },
      },
    });
  };

  const openBranchPicker = (
    event: MouseEvent,
    nodeId: string,
    nodeName: string,
  ) => {
    event.stopPropagation();
    void picker.open({
      anchor: event.currentTarget as HTMLElement,
      payload: {
        title: "Add new branch",
        subtitle: `Branch a new variation from ${nodeName}`,
        onSelect: (operation) => {
          e.addEffect(operation, nodeId);
        },
      },
    });
  };

  return (
    <div class="pipeline-surface">
      <table
        class="pipeline-table"
        aria-label="Images and applied effects"
        style={{ width: `${260 + e.images().length * 288}px` }}
      >
        <colgroup>
          <col style={{ width: "260px" }} />
          <For each={e.images()}>
            {() => <col style={{ width: "288px" }} />}
          </For>
        </colgroup>
        <thead>
          <tr class="pipeline-original-row">
            <th scope="col" class="effect-cell source-label sticky-effect">
              <span class="eyebrow">SHARED PIPELINE</span>
              <h1>Image pipeline</h1>
              <p>
                One column per image.
                <br />
                Hover any pipe to insert an effect.
              </p>
              <span class="source-row-label">
                <Icon name="image" size={15} />
                Original images
                <Icon name="arrow" size={16} />
              </span>
            </th>
            <For each={e.images()}>
              {(image) => <OriginalImageCell image={image} />}
            </For>
          </tr>
        </thead>
        <tbody>
          <For each={e.activeBranchNodes()}>
            {(node, index) => (
              <tr class="pipeline-effect-row" data-step-id={node.id}>
                <th
                  scope="row"
                  class={`effect-cell sticky-effect ${e.selectedNodeId() === node.id ? "selected-effect" : ""} ${!node.step.enabled ? "bypassed-effect" : ""}`}
                >
                  <div class="effect-flow">
                    <span>{String(index() + 1).padStart(2, "0")}</span>
                    <i />
                    <button
                      class="flow-insert-btn"
                      aria-label={`Insert effect before ${node.step.name}`}
                      title={`Insert effect before ${node.step.name}`}
                      onClick={(event) =>
                        openInsertPicker(
                          event,
                          node.parentId,
                          node.id,
                          node.step.name,
                        )
                      }
                    >
                      <Icon name="plus" size={12} />
                    </button>
                    <i />
                    <Icon name="down" size={13} />
                  </div>
                  <EffectControl
                    node={node}
                    onBranch={(event) =>
                      openBranchPicker(event, node.id, node.step.name)
                    }
                  />
                </th>
                <For each={e.images()}>
                  {(image) => (
                    <RenderedImageCell
                      image={image}
                      node={node}
                      index={index()}
                      final={index() === e.activeBranchNodes().length - 1}
                      onInsertBefore={(event) =>
                        openInsertPicker(
                          event,
                          node.parentId,
                          node.id,
                          node.step.name,
                        )
                      }
                    />
                  )}
                </For>
              </tr>
            )}
          </For>
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" class="effect-cell sticky-effect add-effect-cell">
              <div class="pipe-tail">
                <i />
                <button
                  class="pipe-tail-btn"
                  aria-label="Add effect to end of pipeline"
                  title="Add effect (⌘K)"
                  onClick={openAppendPicker}
                >
                  <Icon name="plus" size={15} />
                </button>
                <i />
              </div>
            </th>
            <Show when={e.images().length > 0}>
              <td colspan={e.images().length} class="pipeline-end-note">
                {e.activeBranchNodes().length
                  ? "Final row is ready to export. Select an image, then Export."
                  : "No effects yet. Click + on the left or press ⌘K to add one."}
              </td>
            </Show>
          </tr>
        </tfoot>
      </table>
      <Show when={!e.images().length}>
        <div class="pipeline-empty" role="status">
          <Icon name="image" size={30} />
          <h2>Add your first images</h2>
          <p>
            Drop images here or choose files.
            <br />
            Hover any pipe between images to insert effects.
          </p>
          <button class="add-images-button" onClick={e.openImport}>
            <Icon name="plus" size={16} />
            Add images
          </button>
        </div>
      </Show>
      <EffectPickerMenu controller={picker} side="bottom" align="start" />
    </div>
  );
}
