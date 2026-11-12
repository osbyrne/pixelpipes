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
    color: "#92988e",
    cursor: "pointer",
    flexShrink: 0,
    ":hover": { backgroundColor: "#343831", color: "#e8edde" },
  },
  activeIcon: {
    backgroundColor: "#35402b",
    color: "#d3ef9e",
    borderColor: "#4a5638",
  },
});
