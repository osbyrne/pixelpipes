export type EffectCategory =
  | "Artistic"
  | "Blur"
  | "Color"
  | "Distort & Noise"
  | "Edge Detect"
  | "Enhance"
  | "Tone";

export type EffectDefinition = {
  name: string;
  category: EffectCategory;
  icon: string;
  description: string;
  min: number;
  max: number;
  initial: number;
  step: number;
  unit: string;
  neutral: number | null;
};

type Spec = [
  name: string,
  category: EffectCategory,
  icon: string,
  description: string,
  min: number,
  max: number,
  initial: number,
  unit?: string,
  step?: number,
  neutral?: number | null,
];

const SPECS = {
  // Artistic
  cartoon: ["Cartoon", "Artistic", "wand", "Quantized cel tones with dark ink edges.", 0, 100, 60, "%"],
  halftone: ["Halftone", "Artistic", "grid", "Classic newsprint dot-screen halftone.", 0, 100, 50, "%"],
  oilify: ["Oilify", "Artistic", "wand", "Painterly oil-brush color simplification.", 0, 100, 55, "%"],
  vignette: ["Vignette", "Artistic", "circle", "Draw the eye with optical edge darkening.", 0, 100, 25],
  // Blur
  box_blur: ["Box blur", "Blur", "blur", "Fast uniform square-kernel smoothing.", 0, 20, 4, "px"],
  gaussian_blur: ["Gaussian blur", "Blur", "blur", "Smooth optical Gaussian falloff blur.", 0, 20, 4, "px"],
  motion_blur: ["Motion blur", "Blur", "blur", "Linear directional speed blur.", 0, 30, 8, "px"],
  pixelize: ["Pixelize", "Blur", "grid", "Block-averaged retro mosaic tiles.", 1, 40, 8, "px", 1, 1],
  // Color
  color_to_alpha: ["Color to alpha", "Color", "droplet", "Convert a chosen color into transparency with color and alpha thresholds.", 0, 100, 0, "%", 1, null],
  desaturate: ["Desaturate", "Color", "contrast", "Luminance-weighted black and white.", 0, 100, 100, "%"],
  hue: ["Hue rotate", "Color", "palette", "Rotate all hues around the color wheel.", -180, 180, 30, "°"],
  invert: ["Invert", "Color", "contrast", "Film-negative RGB color inversion.", 0, 100, 100, "%"],
  posterize: ["Posterize", "Color", "layers", "Reduce image to crisp tonal bands.", 2, 16, 5, "lvl", 1, null],
  saturation: ["Saturation", "Color", "droplet", "Boost or mute overall color intensity.", -100, 100, 8],
  sepia: ["Sepia", "Color", "palette", "Warm archival darkroom sepia toning.", 0, 100, 65, "%"],
  solarize: ["Solarize", "Color", "sun", "Sabattier highlight tone inversion.", 0, 100, 50, "%"],
  temperature: ["Temperature", "Color", "thermometer", "Shift white balance warmer or cooler.", -100, 100, 18],
  threshold: ["Threshold", "Color", "contrast", "Hard high-contrast black and white cutoff.", 0, 255, 128, "", 1, null],
  tint: ["Tint", "Color", "droplet", "Balance green and magenta color cast.", -100, 100, 15],
  vibrance: ["Vibrance", "Color", "sparkles", "Lift muted colors without clipping skin tones.", -100, 100, 25],
  // Distort & Noise
  chromatic: ["Chromatic aberration", "Distort & Noise", "split", "RGB lens fringing toward the edges.", 0, 20, 4, "px"],
  grain: ["Film grain", "Distort & Noise", "grain", "Deterministic analog film grain texture.", 0, 100, 12],
  rgb_noise: ["RGB noise", "Distort & Noise", "grain", "Per-channel RGB sensor speckle noise.", 0, 100, 20, "%"],
  swirl: ["Swirl", "Distort & Noise", "refresh", "Whirl and twist pixels around the center.", -180, 180, 45, "°"],
  wave: ["Wave", "Distort & Noise", "wave", "Sinusoidal ripple warp distortion.", 0, 100, 30, "%"],
  // Edge Detect
  dog: ["Difference of Gaussians", "Edge Detect", "edges", "Difference of Gaussians pencil sketch lines.", 0, 100, 60, "%"],
  emboss: ["Emboss", "Edge Detect", "edges", "Directional bas-relief lighting imprint.", 0, 100, 65, "%"],
  laplace: ["Laplace", "Edge Detect", "edges", "Fine isotropic Laplacian edge highlight.", 0, 100, 70, "%"],
  sobel: ["Sobel edge", "Edge Detect", "edges", "Gradient-magnitude contour detection.", 0, 100, 80, "%"],
  // Enhance
  clarity: ["Clarity", "Enhance", "sparkles", "Local midtone punch and micro-contrast.", -100, 100, 30],
  dehaze: ["Dehaze", "Enhance", "sun", "Cut atmospheric haze and deepen blacks.", 0, 100, 30, "%"],
  sharpen: ["Sharpen (Unsharp Mask)", "Enhance", "sparkles", "Crisp detail boost via Unsharp Mask.", 0, 100, 45, "%"],
  // Tone
  brightness: ["Brightness", "Tone", "sun", "Lift or lower overall image luminance.", -100, 100, 15],
  contrast: ["Contrast", "Tone", "contrast", "Expand or soften tonal separation.", -100, 100, 12],
  exposure: ["Exposure", "Tone", "sun", "Photographic stops-based exposure shift.", -2, 2, 0.25, "EV", 0.05],
  gamma: ["Gamma", "Tone", "sliders", "Power-law midtone gamma adjustment.", 0.2, 3, 1.2, "", 0.05, 1],
  highlights: ["Highlights", "Tone", "sun", "Recover or brighten the lightest tones.", -100, 100, -20],
  shadows: ["Shadows", "Tone", "contrast", "Open up or deepen shadow detail.", -100, 100, 25],
} satisfies Record<string, Spec>;

export type Operation = keyof typeof SPECS;

export type Step = {
  id: string;
  type: Operation;
  name: string;
  enabled: boolean;
  value: number;
  color?: string;
  alphaThreshold?: number;
};

export const definitions = Object.fromEntries(
  (Object.entries(SPECS) as [Operation, Spec][]).map(
    ([op, [name, category, icon, description, min, max, initial, unit = "", step = 1, neutral = 0]]) => [
      op,
      { name, category, icon, description, min, max, initial, step, unit, neutral },
    ],
  ),
) as Record<Operation, EffectDefinition>;

export const EFFECT_CATEGORIES: readonly EffectCategory[] = [
  "Artistic",
  "Blur",
  "Color",
  "Distort & Noise",
  "Edge Detect",
  "Enhance",
  "Tone",
];

export const effectGroups: readonly {
  category: EffectCategory;
  operations: readonly Operation[];
}[] = EFFECT_CATEGORIES.map((category) => ({
  category,
  operations: (Object.keys(definitions) as Operation[])
    .filter((op) => definitions[op].category === category)
    .sort((a, b) => definitions[a].name.localeCompare(definitions[b].name)),
}));

export function isValidStep(value: unknown): value is Step {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<Step>;
  if (
    typeof s.id !== "string" ||
    !s.id ||
    typeof s.type !== "string" ||
    !Object.hasOwn(definitions, s.type) ||
    typeof s.name !== "string" ||
    typeof s.enabled !== "boolean" ||
    typeof s.value !== "number" ||
    !Number.isFinite(s.value)
  ) {
    return false;
  }
  const { min, max } = definitions[s.type];
  if (s.value < min || s.value > max) return false;
  if (s.color !== undefined && (typeof s.color !== "string" || !/^#[0-9a-fA-F]{6}$/.test(s.color))) {
    return false;
  }
  if (
    s.alphaThreshold !== undefined &&
    (typeof s.alphaThreshold !== "number" ||
      !Number.isFinite(s.alphaThreshold) ||
      s.alphaThreshold < 0 ||
      s.alphaThreshold > 100)
  ) {
    return false;
  }
  return true;
}

export const PREVIEW_MAX_SIZE = 800;

export function previewSize(width: number, height: number) {
  const scale = Math.min(1, PREVIEW_MAX_SIZE / width, PREVIEW_MAX_SIZE / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
