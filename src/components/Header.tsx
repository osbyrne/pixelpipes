import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../icons";
import { useEditor } from "../editor/context";

export function Header() {
  const {
    project,
    undoStack,
    redoStack,
    notify,
    undo,
    redo,
    openImport,
    setModal,
  } = useEditor();
  return (
    <header {...stylex.attrs(s.header)}>
      <a {...stylex.attrs(s.brand)} href="/" aria-label="Pixelpipes home">
        <img class="brand-mark" src="/icon.svg" width="27" height="27" alt="" />
        pixelpipes<span class="beta">BETA</span>
      </a>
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
        <button
          class="avatar"
          title="Local workspace"
          onClick={() =>
            notify("Your private workspace. Everything stays in your browser.")
          }
        >
          JD
        </button>
      </div>
    </header>
  );
}
