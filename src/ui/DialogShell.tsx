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
  initialFocus?: string;
  children: Element;
}) {
  return (
    <Dialog
      open={props.open}
      modal
      persistentElements={[".toast-region"]}
      onOpenChange={(next) => props.onOpenChange(next)}
    >
      <DialogBackdrop class="fixed inset-0 z-40 m-0 size-full bg-black/38 transition-opacity duration-200 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 liquid:glass-backdrop" />
      <DialogContent
        class="fixed inset-0 z-50 m-auto h-fit max-h-[min(90dvh,calc(100dvh-2rem))] w-[min(30rem,calc(100vw-1.5rem))] overflow-x-hidden overflow-y-auto rounded-3xl border border-border bg-background p-6 text-foreground shadow-[0_24px_64px_-16px_rgb(0_0_0/0.28)] outline-none transition-[opacity,translate] duration-240 ease-spring data-[ending-style]:translate-y-3 data-[ending-style]:opacity-0 data-[ending-style]:duration-150 data-[starting-style]:translate-y-3 data-[starting-style]:opacity-0 liquid:glass-float sm:p-7"
        aria-label={props.label}
        initialFocus={props.initialFocus}
      >
        <div class="flex items-center justify-between gap-3">
          <DialogTitle class="m-0 font-sans text-2xl font-medium tracking-[-0.03em] text-foreground">
            {props.title}
          </DialogTitle>
          <DialogClose
            class="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-transparent bg-transparent text-muted transition-[color,background-color,border-color,box-shadow,scale] duration-150 ease-spring hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] hover:text-foreground liquid:hover:border-glass-edge liquid:hover:shadow-[var(--glass-rim)] liquid:active:scale-95"
            aria-label="Close dialog"
          >
            <Icon name="close" size={16} />
          </DialogClose>
        </div>
        <Show when={props.subtitle}>
          <DialogDescription class="mt-2.5 mb-5 text-[12px] leading-relaxed text-muted">
            {props.subtitle}
          </DialogDescription>
        </Show>
        {props.children}
      </DialogContent>
    </Dialog>
  );
}
