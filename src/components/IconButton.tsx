import * as stylex from "@stylexjs/stylex";
import { styles as s } from "../styles";
import { Icon } from "../icons";

type IconButtonProps = {
  name: string;
  title: string;
  onClick: () => void;
  active?: boolean;
};

export function IconButton(props: IconButtonProps) {
  return (
    <button
      {...stylex.attrs(s.iconButton, props.active && s.activeIcon)}
      title={props.title}
      aria-label={props.title}
      onClick={props.onClick}
    >
      <Icon name={props.name} />
    </button>
  );
}
