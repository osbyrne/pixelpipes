import { useEditor } from "../editor/context";

export function StatusBar() {
  const { dimensions } = useEditor();
  return (
    <footer class="statusbar">
      <span>
        <span class="status-dot" />
        All systems flowing
      </span>
      <div>
        <span>
          {dimensions().width} × {dimensions().height} px
        </span>
        <span>RGB · 8 bit</span>
        <span>sRGB IEC61966-2.1</span>
        <span class="status-flower">✳</span>
      </div>
    </footer>
  );
}
