import { createEffect, createMemo, onSettled, type ParentProps } from "solid-js";
import {
  attachLiquidUiListeners,
  useLiquidUiEnabled,
  useLiquidUiPreferences,
} from "../lib/liquid-ui";
import {
  LiquidGlassProvider,
  type LiquidGlassOptics,
} from "./LiquidGlass";

/** Mirrors the device's light/dark preference onto the document. */
export function SystemTheme() {
  onSettled(() => {
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      document.documentElement.dataset.theme = preference.matches
        ? "dark"
        : "light";
    };
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  });
  return null;
}

/**
 * Mirrors Liquid UI preferences onto `<html>` for Tailwind `liquid:` glass
 * surfaces and supplies live optics to descendant `LiquidGlass` surfaces.
 */
export function LiquidTheme(props: ParentProps) {
  onSettled(() => attachLiquidUiListeners());

  const enabled = useLiquidUiEnabled();
  const preferences = useLiquidUiPreferences();
  const optics = createMemo<LiquidGlassOptics>(() => ({
    enabled: enabled(),
    refraction: preferences().refraction,
    blur: preferences().blur,
    opacity: preferences().opacity,
  }));

  createEffect(optics, ({ enabled, blur, opacity }) => {
    const root = document.documentElement;
    root.dataset.liquid = enabled ? "on" : "off";
    root.style.setProperty("--glass-blur", `${blur}px`);
    root.style.setProperty("--glass-opacity", `${opacity}%`);
  });

  return (
    <LiquidGlassProvider value={optics}>{props.children}</LiquidGlassProvider>
  );
}
