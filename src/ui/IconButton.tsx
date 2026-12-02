import { Icon } from "./Icon";

export type IconButtonProps = {
  name: string;
  size?: number;
  title: string;
  onClick: (event: MouseEvent) => void;
  active?: boolean;
  disabled?: boolean;
  class?: string;
};

export function IconButton(props: IconButtonProps) {
  return (
    <button
      type="button"
      class={[
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-transparent bg-transparent text-muted transition-[color,background-color,border-color,box-shadow,scale] duration-150 ease-spring hover:enabled:bg-[color-mix(in_srgb,var(--foreground)_8%,transparent)] hover:enabled:text-foreground liquid:hover:enabled:border-glass-edge liquid:hover:enabled:shadow-[var(--glass-rim)] liquid:active:enabled:scale-95 disabled:cursor-default disabled:opacity-35",
        props.active &&
          "border-border bg-surface-hover text-foreground liquid:border-glass-edge liquid:bg-[color-mix(in_srgb,var(--foreground)_12%,transparent)] liquid:shadow-[var(--glass-rim)]",
        props.class,
      ]}
      disabled={props.disabled}
      title={props.title}
      aria-label={props.title}
      onClick={(event) => props.onClick(event)}
    >
      <Icon name={props.name} size={props.size ?? 16} />
    </button>
  );
}
