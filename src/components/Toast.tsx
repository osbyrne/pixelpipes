import { Toast as UiToast, ToastRegion, ToastTitle } from "@ui-sdk/solid/toast";
import { Icon } from "../ui/Icon";
import { useEditor } from "../editor/context";

export function Toast() {
  const { toaster } = useEditor();
  return (
    <ToastRegion
      toaster={toaster}
      side="bottom"
      align="center"
      class="toast-region pointer-events-none fixed bottom-6 left-1/2 z-[60] m-0 flex -translate-x-1/2 flex-col items-center gap-2 border-0 bg-transparent p-0"
    >
      {() => (
        <UiToast class="pointer-events-auto flex max-w-[90vw] items-center gap-2.5 rounded-2xl border border-border-strong bg-background px-4 py-3 text-[12px] text-foreground shadow-[0_10px_24px_-6px_rgb(0_0_0/0.16)] transition-[opacity,transform] duration-200 ease-spring data-[ending-style]:translate-y-2 data-[ending-style]:opacity-0 data-[starting-style]:translate-y-2 data-[starting-style]:opacity-0 liquid:glass-float">
          <Icon name="check" size={16} />
          <ToastTitle />
        </UiToast>
      )}
    </ToastRegion>
  );
}
