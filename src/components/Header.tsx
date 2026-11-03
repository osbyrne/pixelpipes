import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../icons";
import { useEditor } from "../editor/context";

export function Header() {
  const {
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
            {...stylex.attrs(s.iconButton)}
            disabled={!undoStack().length}
            title="Undo (⌘Z)"
            onClick={undo}
          >
            <Icon name="undo" size={17} />
          </button>
          <button
            {...stylex.attrs(s.iconButton)}
            disabled={!redoStack().length}
            title="Redo (⌘⇧Z)"
            onClick={redo}
          >
            <Icon name="redo" size={17} />
          </button>
        </div>
        <button {...stylex.attrs(s.button)} onClick={() => openImport()}>
          <Icon name="plus" size={16} />
          Import image
        </button>
        <button
          {...stylex.attrs(s.button, s.primary)}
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
