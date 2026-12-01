import * as stylex from "@stylexjs/stylex";

export const buttonStyles = stylex.create({
  iconButton: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 32,
    height: 32,
    borderRadius: 5,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "transparent",
    backgroundColor: "transparent",
    color: "var(--px-gray-800)",
    cursor: "pointer",
    flexShrink: 0,
    ":hover": { backgroundColor: "var(--px-gray-300)", color: "var(--px-gray-1000)" },
  },
  activeIcon: {
    backgroundColor: "var(--px-gray-300)",
    color: "var(--px-gray-1000)",
    borderColor: "var(--px-border)",
  },
});
