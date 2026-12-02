import { Switch as UiSwitch, SwitchThumb } from "@ui-sdk/solid/switch";

export type GlassSwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
  "data-testid"?: string;
  class?: string;
};

export function GlassSwitch(props: GlassSwitchProps) {
  return (
    <UiSwitch
      class={[
        "group relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border bg-surface p-0.5 transition-[background-color,border-color,box-shadow] duration-200 data-[checked]:border-primary data-[checked]:bg-primary data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 liquid:glass-track liquid:data-[checked]:glass-switch-checked",
        props.class,
      ]}
      checked={props.checked}
      disabled={props.disabled}
      aria-label={props["aria-label"]}
      data-testid={props["data-testid"]}
      onCheckedChange={props.onCheckedChange}
    >
      <SwitchThumb class="block size-4.5 rounded-full bg-background shadow-[0_1px_3px_rgb(0_0_0/0.24)] transition-[transform,background-color,box-shadow] duration-200 ease-spring group-data-[checked]:translate-x-5 group-data-[checked]:bg-primary-foreground liquid:bg-[linear-gradient(180deg,rgb(255_255_255/0.6),rgb(255_255_255/0)_60%)] liquid:shadow-[var(--glass-rim-strong),0_2px_6px_rgb(0_0_0/0.22)]" />
    </UiSwitch>
  );
}
