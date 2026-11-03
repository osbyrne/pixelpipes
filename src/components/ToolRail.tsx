import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { useEditor } from "../editor/context";
import { IconButton } from "./IconButton";

export function ToolRail() {
  const { tab, showGrid, setModal, setTab, setShowGrid } = useEditor();
  return (
    <nav {...stylex.attrs(s.rail)} aria-label="Workspace tools">
      <IconButton
        name="pipeline"
        title="Editing pipeline"
        onClick={() => setTab("pipeline")}
        active={tab() === "pipeline"}
      />
      <IconButton
        name="folder"
        title="Source images"
        onClick={() => setTab("files")}
        active={tab() === "files"}
      />
      <IconButton
        name="history"
        title="Edit history"
        onClick={() => setTab("history")}
        active={tab() === "history"}
      />
      <div class="rail-line" />
      <IconButton
        name="grid"
        title="Composition grid"
        onClick={() => setShowGrid((v) => !v)}
        active={showGrid()}
      />
      <div class="rail-bottom">
        <IconButton
          name="help"
          title="Help & shortcuts"
          onClick={() => setModal("help")}
        />
        <button
          class="tiny-avatar"
          title="Workspace settings"
          onClick={() => setModal("project")}
        >
          J
        </button>
      </div>
    </nav>
  );
}
