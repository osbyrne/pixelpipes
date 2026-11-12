import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "@pixel/ui/Icon";
import { buttonStyles } from "@pixel/ui/button-styles";
import { useEditor } from "../editor/context";

export function Header() {
  const {
    images,
    project,
    undoStack,
    redoStack,
    undo,
    redo,
    openImport,
    setModal,
  } = useEditor();
  return (
    <header {...stylex.attrs(s.header)}>
      <div class="project-crumb">
        <span class="muted">Workspace</span>
        <Icon name="chevron" size={13} />
        <button class="project-name" onClick={() => setModal("project")}>
          {project()}
          <Icon name="down" size={13} />
        </button>
        <span class="saved">
          <span /> All changes saved
        </span>
      </div>
      <div class="header-right">
        <div class="history-buttons">
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            disabled={!undoStack().length}
            title="Undo (⌘Z)"
            aria-label="Undo (⌘Z)"
            onClick={undo}
          >
            <Icon name="undo" size={17} />
          </button>
          <button
            {...stylex.attrs(buttonStyles.iconButton)}
            disabled={!redoStack().length}
            title="Redo (⌘⇧Z)"
            aria-label="Redo (⌘⇧Z)"
            onClick={redo}
          >
            <Icon name="redo" size={17} />
          </button>
        </div>
        <button {...stylex.attrs(s.button)} onClick={() => openImport()}>
          <Icon name="plus" size={16} />
          Import images
        </button>
        <button
          {...stylex.attrs(s.button, s.primary)}
          disabled={!images().length}
          onClick={() => setModal("export")}
        >
          <Icon name="export" size={16} />
          Export
          <Icon name="down" size={13} />
        </button>
      </div>
    </header>
  );
}
