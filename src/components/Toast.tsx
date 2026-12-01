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
      class="toast-region"
    >
      {() => (
        <UiToast class="toast">
          <Icon name="check" size={16} />
          <ToastTitle />
        </UiToast>
      )}
    </ToastRegion>
  );
}
