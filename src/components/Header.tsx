import * as stylex from "@stylexjs/stylex";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/solid/segmented-control";
import { styles as s } from "../styles";
import { Icon } from "../ui/Icon";
import { buttonStyles } from "../ui/button-styles";
import { useEditor } from "../editor/context";
import type { WorkspaceView } from "../editor/create-editor";

export function Header() {
  const e = useEditor();
  return (
    <header {...stylex.attrs(s.header)}>
      <div class="project-crumb">
        <span class="muted">Pixelpipes</span>
        <Icon name="chevron" size={13} />
        <button class="project-name" onClick={() => e.setModal("project")}>
          {e.document().name}
          <Icon name="down" size={13} />
        </button>
        <span class="saved">
          <span /> All changes saved
        </span>
      </div>

      <SegmentedControl
        class="view-switcher"
        aria-label="Workspace view"
        value={e.view()}
        onValueChange={(next) => {
          if (next === "tree" || next === "pipes") {
            e.setView(next as WorkspaceView);
          }
        }}
      >
        <SegmentedControlIndicator class="view-switcher-indicator" />
        <SegmentedControlItem
          class="view-option"
          value="tree"
          title="Effect canvas view (⌘1)"
        >
          <Icon name="layers" size={15} />
          Tree
        </SegmentedControlItem>
        <SegmentedControlItem
          class="view-option"
          value="pipes"
          title="Pipes table view (⌘2)"
        >
          <Icon name="pipeline" size={15} />
          Pipes
        </SegmentedControlItem>
      </SegmentedControl>

      <div class="header-right">
        <div class="history-buttons">
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            disabled={!e.undoStack().length}
            title="Undo (⌘Z)"
            aria-label="Undo (⌘Z)"
            onClick={e.undo}
          >
            <Icon name="undo" size={17} />
          </button>
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            disabled={!e.redoStack().length}
            title="Redo (⌘⇧Z)"
            aria-label="Redo (⌘⇧Z)"
            onClick={e.redo}
          >
            <Icon name="redo" size={17} />
          </button>
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            title="Help and shortcuts"
            aria-label="Help and shortcuts"
            onClick={() => e.setModal("help")}
          >
            <Icon name="help" size={17} />
          </button>
        </div>
        <button
          {...stylex.attrs(s.button)}
          disabled={e.importing()}
          onClick={() => e.openImport()}
        >
          <Icon name="plus" size={16} />
          {e.importing() ? "Importing…" : "Import images"}
        </button>
        <button
          {...stylex.attrs(s.button, s.primary)}
          disabled={!e.images().length}
          onClick={() => e.setModal("export")}
        >
          <Icon name="export" size={16} />
          Export
          <Icon name="down" size={13} />
        </button>
      </div>
    </header>
  );
}
