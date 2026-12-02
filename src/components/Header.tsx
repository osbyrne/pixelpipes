import { Icon } from "../ui/Icon";
import { IconButton } from "../ui/IconButton";
import { Button } from "../ui/Button";
import { LiquidGlassLayer } from "../ui/LiquidGlass";
import { useEditor } from "../editor/context";

export function Header() {
  const e = useEditor();
  return (
    <header class="pointer-events-none absolute top-4 right-4 z-20 flex items-center justify-end">
      <div class="ui-island pointer-events-auto relative flex items-center gap-1.5 rounded-full border border-border bg-background/90 px-2 py-1.5 shadow-[0_8px_28px_rgb(0_0_0/0.12)] liquid:glass-panel liquid:bg-transparent">
        <LiquidGlassLayer radius={999} />
        <div class="relative z-10 flex items-center gap-0.5 max-[680px]:hidden">
          <IconButton
            name="undo"
            size={16}
            disabled={!e.undoStack().length}
            title="Undo (⌘Z)"
            onClick={e.undo}
          />
          <IconButton
            name="redo"
            size={16}
            disabled={!e.redoStack().length}
            title="Redo (⌘⇧Z)"
            onClick={e.redo}
          />
          <IconButton
            name="settings"
            size={16}
            active={e.modal() === "settings"}
            title="Liquid UI settings"
            onClick={() => e.setModal("settings")}
          />
          <IconButton
            name="help"
            size={16}
            active={e.modal() === "help"}
            title="Help and shortcuts"
            onClick={() => e.setModal("help")}
          />
        </div>
        <span class="relative z-10 mx-0.5 h-4.5 w-px bg-border max-[680px]:hidden" />
        <div class="relative z-10 flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={e.importing()}
            onClick={() => e.openImport()}
          >
            <Icon name="plus" size={15} />
            {e.importing() ? "Importing…" : "Import images"}
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!e.images().length}
            onClick={() => e.setModal("export")}
          >
            <Icon name="export" size={15} />
            Export
            <Icon name="down" size={13} />
          </Button>
        </div>
      </div>
    </header>
  );
}
