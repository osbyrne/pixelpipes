import { omit, type ParentProps } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Button as UiButton } from "@ui-sdk/solid/button";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger-soft";
export type ButtonSize = "sm" | "md" | "lg";

const baseClass =
  "inline-flex items-center justify-center gap-1.5 rounded-full border font-medium leading-tight no-underline whitespace-nowrap select-none cursor-pointer transition-[color,background-color,border-color,box-shadow,translate,scale] duration-150 ease-spring disabled:opacity-45 disabled:cursor-not-allowed data-[disabled]:opacity-45 data-[disabled]:cursor-not-allowed";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "[--btn-bg:var(--primary)] [--glass-body:calc(74%+var(--glass-opacity)*0.22)] bg-primary text-primary-foreground border-primary hover:enabled:bg-[color-mix(in_oklab,var(--primary)_88%,var(--background))] liquid:enabled:glass-btn liquid:enabled:hover:glass-btn-hover liquid:enabled:active:scale-[0.97]",
  secondary:
    "[--btn-bg:var(--secondary)] bg-secondary text-secondary-foreground border-border hover:enabled:bg-[color-mix(in_oklab,var(--secondary)_90%,var(--foreground))] liquid:enabled:glass-btn liquid:enabled:hover:glass-btn-hover liquid:enabled:active:scale-[0.97]",
  ghost:
    "[--btn-bg:transparent] bg-transparent text-foreground border-transparent hover:enabled:bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)] liquid:enabled:hover:glass-btn liquid:enabled:hover:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] liquid:enabled:focus-visible:glass-btn liquid:enabled:active:glass-btn liquid:enabled:active:scale-[0.97]",
  "danger-soft":
    "[--btn-bg:color-mix(in_oklab,var(--error)_12%,var(--background))] bg-[color-mix(in_oklab,var(--error)_12%,var(--background))] text-error border-[color-mix(in_oklab,var(--error)_24%,transparent)] hover:enabled:bg-[color-mix(in_oklab,var(--error)_18%,var(--background))] liquid:enabled:glass-btn liquid:enabled:hover:glass-btn-hover liquid:enabled:active:scale-[0.97]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-8 px-3 text-[12px]",
  md: "min-h-9 px-3.5 text-[12px]",
  lg: "min-h-11 px-5 text-[13px]",
};

const iconOnlySizes: Record<ButtonSize, string> = {
  sm: "size-8 p-0",
  md: "size-9 p-0",
  lg: "size-11 p-0",
};

export function buttonClass(
  variant: ButtonVariant = "secondary",
  size: ButtonSize = "md",
  iconOnly = false,
) {
  return `${baseClass} ${variantClasses[variant]} ${iconOnly ? iconOnlySizes[size] : sizeClasses[size]}`;
}

export type ButtonProps = ParentProps<
  Omit<
    JSX.ButtonHTMLAttributes<HTMLButtonElement>,
    "children" | "type" | "style"
  > & {
    type?: "button" | "submit" | "reset";
    style?: string | JSX.CSSProperties;
    variant?: ButtonVariant;
    size?: ButtonSize;
    iconOnly?: boolean;
  }
>;

export function Button(props: ButtonProps) {
  const rest = omit(
    props,
    "variant",
    "size",
    "iconOnly",
    "class",
    "disabled",
    "type",
    "children",
  );
  return (
    <UiButton
      type={props.type ?? "button"}
      disabled={Boolean(props.disabled)}
      {...rest}
      class={[
        buttonClass(props.variant, props.size, props.iconOnly),
        props.class,
      ]}
    >
      {props.children}
    </UiButton>
  );
}
