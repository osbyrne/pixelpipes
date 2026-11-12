import type { Operation } from "@pixel/effects";

export const effectPresentation: Record<
  Operation,
  { icon: string; description: string }
> = {
  exposure: { icon: "sun", description: "Find the light. Set the mood." },
  contrast: {
    icon: "contrast",
    description: "Give your image a little more depth.",
  },
  temperature: {
    icon: "thermometer",
    description: "A little warmer. A little more you.",
  },
  saturation: {
    icon: "droplet",
    description: "Bring your colors to life.",
  },
  grain: {
    icon: "grain",
    description: "Perfectly imperfect. Add some texture.",
  },
  vignette: {
    icon: "circle",
    description: "Draw the eye to what matters.",
  },
};
