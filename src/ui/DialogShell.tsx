import { Show, type Element } from "solid-js";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/solid/dialog";
import { Icon } from "./Icon";

export function DialogShell(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  title: string;
  subtitle?: string;
  children: Element;
}) {
  return (
    <Dialog open={props.open} onOpenChange={(next) => props.onOpenChange(next)}>
      <DialogBackdrop class="dialog-backdrop" />
      <DialogContent class="dialog-content" aria-label={props.label}>
        <div class="modal-title">
          <DialogTitle>{props.title}</DialogTitle>
          <DialogClose class="dialog-close-btn" aria-label="Close dialog">
            <Icon name="close" size={16} />
          </DialogClose>
        </div>
        <Show when={props.subtitle}>
          <DialogDescription class="modal-subtitle">
            {props.subtitle}
          </DialogDescription>
        </Show>
        {props.children}
      </DialogContent>
    </Dialog>
  );
}
