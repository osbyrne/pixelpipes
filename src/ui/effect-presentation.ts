import { definitions, type EffectCategory } from "../effects";

export const categoryPresentation: Record<
  EffectCategory,
  { icon: string; description: string }
> = {
  Artistic: { icon: "wand", description: "Painterly, comic, and optical styles" },
  Blur: { icon: "blur", description: "Softening, motion, and mosaic filters" },
  Color: { icon: "palette", description: "Hue, balance, monochrome, and color maps" },
  "Distort & Noise": { icon: "wave", description: "Geometric warps, grain, and lens fringes" },
  "Edge Detect": { icon: "edges", description: "Contours, reliefs, and sketch outlines" },
  Enhance: { icon: "sparkles", description: "Sharpening, local contrast, and dehazing" },
  Output: { icon: "export", description: "Rename patterns, formats, compression, and metadata" },
  Tone: { icon: "sliders", description: "Exposure, brightness, contrast, and curves" },
  Transform: { icon: "crop", description: "Scale dimensions, pixel density, and crop to content" },
};

export const effectPresentation = definitions;
