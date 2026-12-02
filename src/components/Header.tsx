import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../ui/Icon";
import { buttonStyles } from "../ui/button-styles";
import { useEditor } from "../editor/context";

export function Header() {
  const e = useEditor();
  return (
    <header class="app-header">
      <div class="ui-island actions-island">
        <div class="history-buttons">
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            disabled={!e.undoStack().length}
            title="Undo (⌘Z)"
            aria-label="Undo (⌘Z)"
            onClick={e.undo}
          >
            <Icon name="undo" size={16} />
          </button>
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            disabled={!e.redoStack().length}
            title="Redo (⌘⇧Z)"
            aria-label="Redo (⌘⇧Z)"
            onClick={e.redo}
          >
            <Icon name="redo" size={16} />
          </button>
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            title="Help and shortcuts"
            aria-label="Help and shortcuts"
            onClick={() => e.setModal("help")}
          >
            <Icon name="help" size={16} />
          </button>
        </div>
        <span class="island-divider" />
        <button
          {...stylex.attrs(s.button)}
          disabled={e.importing()}
          onClick={() => e.openImport()}
        >
          <Icon name="plus" size={15} />
          {e.importing() ? "Importing…" : "Import images"}
        </button>
        <button
          {...stylex.attrs(s.button, s.primary)}
          disabled={!e.images().length}
          onClick={() => e.setModal("export")}
        >
          <Icon name="export" size={15} />
          Export
          <Icon name="down" size={13} />
        </button>
      </div>
    </header>
  );
}
