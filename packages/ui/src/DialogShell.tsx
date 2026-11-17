import type { Element } from "solid-js";
import * as stylex from "@stylexjs/stylex";
import { IconButton } from "./IconButton";

const styles = stylex.create({
  backdrop: {
    position: "fixed",
    inset: 0,
    backgroundColor: "var(--pixel-dialog-backdrop)",
    backdropFilter: "blur(6px)",
    zIndex: 30,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  dialog: {
    width: 480,
    maxWidth: "100%",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--pixel-dialog-border)",
    borderRadius: 14,
    padding: 26,
    backgroundColor: "var(--pixel-dialog-surface)",
    boxShadow: "0 24px 100px rgb(0 0 0 / 0.53)",
  },
});

export function DialogShell(props: {
  label: string;
  title: string;
  onClose: () => void;
  children: Element;
}) {
  return (
    <div
      {...stylex.attrs(styles.backdrop)}
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
    >
      <section
        {...stylex.attrs(styles.dialog)}
        role="dialog"
        aria-modal="true"
        aria-label={props.label}
      >
        <div class="modal-title">
          <h2>{props.title}</h2>
          <IconButton name="close" title="Close dialog" onClick={props.onClose} />
        </div>
        {props.children}
      </section>
    </div>
  );
}
