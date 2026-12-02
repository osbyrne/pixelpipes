export type EffectCategory =
  | "Artistic"
  | "Blur"
  | "Color"
  | "Distort & Noise"
  | "Edge Detect"
  | "Enhance"
  | "Output"
  | "Tone"
  | "Transform";

export type BlendMode = "replace" | "normal";
export type InterpolationMode = "none" | "linear" | "cubic" | "lanczos";
export type ResolutionUnit = "ppi" | "ppmm";
export type ThresholdChannel =
  | "luma"
  | "value"
  | "red"
  | "green"
  | "blue"
  | "alpha";
export type CropMode = "auto" | "alpha" | "color";
export type ExportFormat = "image/png" | "image/jpeg" | "image/webp";

export type ExportMetadataConfig = {
  keepResolution: boolean;
  keepColorProfile: boolean;
  keepSoftware: boolean;
  keepExif: boolean;
};

export type ExportStepConfig = {
  filenameTemplate: string;
  format: ExportFormat;
  compressionLevel: number;
  quality: number;
  pngTransparency: boolean;
  backgroundColor: string;
  metadata: ExportMetadataConfig;
};

export const DEFAULT_EXPORT_CONFIG: ExportStepConfig = {
  filenameTemplate: "{file-name}",
  format: "image/png",
  compressionLevel: 6,
  quality: 92,
  pngTransparency: true,
  backgroundColor: "#ffffff",
  metadata: {
    keepResolution: true,
    keepColorProfile: true,
    keepSoftware: false,
    keepExif: false,
  },
};

export function createDefaultExportConfig(): ExportStepConfig {
  return {
    ...DEFAULT_EXPORT_CONFIG,
    metadata: { ...DEFAULT_EXPORT_CONFIG.metadata },
  };
}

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
  color_to_alpha: ["Color to alpha", "Color", "droplet", "Convert a chosen color into transparency with thresholds, blend mode, and opacity.", 0, 100, 0, "%", 1, null],
  desaturate: ["Desaturate", "Color", "contrast", "Luminance-weighted black and white.", 0, 100, 100, "%"],
  hue: ["Hue rotate", "Color", "palette", "Rotate all hues around the color wheel.", -180, 180, 30, "°"],
  invert: ["Invert", "Color", "contrast", "Film-negative RGB color inversion.", 0, 100, 100, "%"],
  posterize: ["Posterize", "Color", "layers", "Reduce image to crisp tonal bands.", 2, 16, 5, "lvl", 1, null],
  saturation: ["Saturation", "Color", "droplet", "Boost or mute overall color intensity.", -100, 100, 8],
  sepia: ["Sepia", "Color", "palette", "Warm archival darkroom sepia toning.", 0, 100, 65, "%"],
  solarize: ["Solarize", "Color", "sun", "Sabattier highlight tone inversion.", 0, 100, 50, "%"],
  temperature: ["Temperature", "Color", "thermometer", "Shift white balance warmer or cooler.", -100, 100, 18],
  threshold: ["Threshold", "Color", "contrast", "Hard black and white cutoff by channel and range.", 0, 255, 128, "", 1, null],
  threshold_alpha: ["Threshold alpha", "Color", "droplet", "Snap semi-transparent pixels to fully opaque or transparent.", 0, 1, 0.3, "", 0.01, null],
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
  // Output
  export: ["Export", "Output", "export", "Codify filename template, format, compression, transparency, and metadata.", 0, 100, 0, "", 1, null],
  // Tone
  brightness: ["Brightness", "Tone", "sun", "Lift or lower overall image luminance.", -100, 100, 15],
  brightness_contrast: ["Brightness-Contrast", "Tone", "contrast", "GIMP brightness & contrast (-127 to +127) to expand or flatten tones.", -127, 127, 25, "", 1, null],
  contrast: ["Contrast", "Tone", "contrast", "Expand or soften tonal separation.", -100, 100, 12],
  exposure: ["Exposure", "Tone", "sun", "Photographic stops-based exposure shift.", -2, 2, 0.25, "EV", 0.05],
  gamma: ["Gamma", "Tone", "sliders", "Power-law midtone gamma adjustment.", 0.2, 3, 1.2, "", 0.05, 1],
  highlights: ["Highlights", "Tone", "sun", "Recover or brighten the lightest tones.", -100, 100, -20],
  shadows: ["Shadows", "Tone", "contrast", "Open up or deepen shadow detail.", -100, 100, 25],
  // Transform
  crop_to_content: ["Crop to content", "Transform", "crop", "Trim outer transparent or uniform margins to content bounds.", 0, 200, 0, "px", 1, null],
  scale_image: ["Scale image", "Transform", "fit", "Resize output dimensions, pixel density (DPI / px/mm), and interpolation.", 1, 16000, 4000, "px", 1, null],
} satisfies Record<string, Spec>;

export type Operation = keyof typeof SPECS;

export type Step = {
  id: string;
  type: Operation;
  name: string;
  enabled: boolean;
  value: number;
  // Color to alpha
  color?: string;
  alphaThreshold?: number;
  blendMode?: BlendMode;
  opacity?: number;
  // Brightness-Contrast
  brightness?: number;
  // Threshold
  thresholdHigh?: number;
  channel?: ThresholdChannel;
  // Scale image
  targetHeight?: number;
  lockAspect?: boolean;
  interpolation?: InterpolationMode;
  resolution?: number;
  resolutionY?: number;
  lockResolution?: boolean;
  resolutionUnit?: ResolutionUnit;
  // Crop to content
  cropMode?: CropMode;
  // Export step
  exportConfig?: ExportStepConfig;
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
  "Output",
  "Tone",
  "Transform",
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

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_BLEND_MODES = new Set<string>(["replace", "normal"]);
const VALID_INTERPOLATIONS = new Set<string>(["none", "linear", "cubic", "lanczos"]);
const VALID_RES_UNITS = new Set<string>(["ppi", "ppmm"]);
const VALID_CHANNELS = new Set<string>(["luma", "value", "red", "green", "blue", "alpha"]);
const VALID_CROP_MODES = new Set<string>(["auto", "alpha", "color"]);
const VALID_EXPORT_FORMATS = new Set<string>(["image/png", "image/jpeg", "image/webp"]);

function isValidExportConfig(value: unknown): value is ExportStepConfig {
  if (!value || typeof value !== "object") return false;
  const c = value as Partial<ExportStepConfig>;
  if (
    typeof c.filenameTemplate !== "string" ||
    typeof c.format !== "string" ||
    !VALID_EXPORT_FORMATS.has(c.format) ||
    typeof c.compressionLevel !== "number" ||
    !Number.isFinite(c.compressionLevel) ||
    c.compressionLevel < 0 ||
    c.compressionLevel > 9 ||
    typeof c.quality !== "number" ||
    !Number.isFinite(c.quality) ||
    c.quality < 1 ||
    c.quality > 100 ||
    typeof c.pngTransparency !== "boolean" ||
    typeof c.backgroundColor !== "string" ||
    !HEX_COLOR_RE.test(c.backgroundColor)
  ) {
    return false;
  }
  if (!c.metadata || typeof c.metadata !== "object") return false;
  const m = c.metadata as Partial<ExportMetadataConfig>;
  return (
    typeof m.keepResolution === "boolean" &&
    typeof m.keepColorProfile === "boolean" &&
    typeof m.keepSoftware === "boolean" &&
    typeof m.keepExif === "boolean"
  );
}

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
  if (s.color !== undefined && (typeof s.color !== "string" || !HEX_COLOR_RE.test(s.color))) {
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
  if (s.blendMode !== undefined && (typeof s.blendMode !== "string" || !VALID_BLEND_MODES.has(s.blendMode))) {
    return false;
  }
  if (
    s.opacity !== undefined &&
    (typeof s.opacity !== "number" || !Number.isFinite(s.opacity) || s.opacity < 0 || s.opacity > 100)
  ) {
    return false;
  }
  if (
    s.brightness !== undefined &&
    (typeof s.brightness !== "number" || !Number.isFinite(s.brightness) || s.brightness < -127 || s.brightness > 127)
  ) {
    return false;
  }
  if (
    s.thresholdHigh !== undefined &&
    (typeof s.thresholdHigh !== "number" || !Number.isFinite(s.thresholdHigh) || s.thresholdHigh < 0 || s.thresholdHigh > 255)
  ) {
    return false;
  }
  if (s.channel !== undefined && (typeof s.channel !== "string" || !VALID_CHANNELS.has(s.channel))) {
    return false;
  }
  if (
    s.targetHeight !== undefined &&
    (typeof s.targetHeight !== "number" || !Number.isFinite(s.targetHeight) || s.targetHeight < 1 || s.targetHeight > 16000)
  ) {
    return false;
  }
  if (s.lockAspect !== undefined && typeof s.lockAspect !== "boolean") {
    return false;
  }
  if (s.interpolation !== undefined && (typeof s.interpolation !== "string" || !VALID_INTERPOLATIONS.has(s.interpolation))) {
    return false;
  }
  if (
    s.resolution !== undefined &&
    (typeof s.resolution !== "number" || !Number.isFinite(s.resolution) || s.resolution < 1 || s.resolution > 10000)
  ) {
    return false;
  }
  if (
    s.resolutionY !== undefined &&
    (typeof s.resolutionY !== "number" || !Number.isFinite(s.resolutionY) || s.resolutionY < 1 || s.resolutionY > 10000)
  ) {
    return false;
  }
  if (s.lockResolution !== undefined && typeof s.lockResolution !== "boolean") {
    return false;
  }
  if (s.resolutionUnit !== undefined && (typeof s.resolutionUnit !== "string" || !VALID_RES_UNITS.has(s.resolutionUnit))) {
    return false;
  }
  if (s.cropMode !== undefined && (typeof s.cropMode !== "string" || !VALID_CROP_MODES.has(s.cropMode))) {
    return false;
  }
  if (s.exportConfig !== undefined && !isValidExportConfig(s.exportConfig)) {
    return false;
  }
  return true;
}

export function stepExtraKey(step: Step): unknown[] {
  switch (step.type) {
    case "color_to_alpha":
      return [
        step.color ?? "#ffffff",
        step.alphaThreshold ?? 100,
        step.blendMode ?? "replace",
        step.opacity ?? 100,
      ];
    case "brightness_contrast":
      return [step.brightness ?? 0];
    case "threshold":
      return [step.thresholdHigh ?? 255, step.channel ?? "luma"];
    case "scale_image":
      return [
        step.targetHeight ?? null,
        step.lockAspect ?? true,
        step.interpolation ?? "cubic",
        step.resolution ?? 250,
        step.resolutionY ?? null,
        step.lockResolution ?? true,
        step.resolutionUnit ?? "ppi",
      ];
    case "crop_to_content":
      return [step.cropMode ?? "auto"];
    case "export": {
      const cfg = step.exportConfig ?? DEFAULT_EXPORT_CONFIG;
      return [cfg.format, cfg.pngTransparency, cfg.backgroundColor];
    }
    default:
      return [];
  }
}

export const PREVIEW_MAX_SIZE = 800;

export function previewSize(width: number, height: number) {
  const scale = Math.min(1, PREVIEW_MAX_SIZE / width, PREVIEW_MAX_SIZE / height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
