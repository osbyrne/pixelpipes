import * as stylex from "@stylexjs/stylex";
import { Icon } from "./Icon";
import { buttonStyles } from "./button-styles";

export type IconButtonProps = {
  name: string;
  title: string;
  onClick: (event: MouseEvent) => void;
  active?: boolean;
  disabled?: boolean;
};

export function IconButton(props: IconButtonProps) {
  return (
    <button
      {...stylex.attrs(
        buttonStyles.iconButton,
        props.active && buttonStyles.activeIcon,
      )}
      disabled={props.disabled}
      title={props.title}
      aria-label={props.title}
      onClick={(event) => props.onClick(event)}
    >
      <Icon name={props.name} />
    </button>
  );
}
