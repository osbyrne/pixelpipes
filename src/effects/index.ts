export type Operation =
  "exposure" | "contrast" | "temperature" | "saturation" | "grain" | "vignette";
export type Step = {
  id: string;
  type: Operation;
  name: string;
  enabled: boolean;
  value: number;
};
export const definitions: Record<
  Operation,
  {
    name: string;
    min: number;
    max: number;
    initial: number;
    unit: string;
  }
> = {
  exposure: {
    name: "Exposure",
    min: -2,
    max: 2,
    initial: 0.25,
    unit: "EV",
  },
  contrast: {
    name: "Contrast",
    min: -100,
    max: 100,
    initial: 12,
    unit: "",
  },
  temperature: {
    name: "Temperature",
    min: -100,
    max: 100,
    initial: 18,
    unit: "",
  },
  saturation: {
    name: "Saturation",
    min: -100,
    max: 100,
    initial: 8,
    unit: "",
  },
  grain: {
    name: "Film grain",
    min: 0,
    max: 100,
    initial: 12,
    unit: "",
  },
  vignette: {
    name: "Vignette",
    min: 0,
    max: 100,
    initial: 25,
    unit: "",
  },
};
/** Checks untrusted data, such as a saved project, for a well-formed step whose value is in range. */
export function isValidStep(value: unknown): value is Step {
  if (!value || typeof value !== "object") return false;
  const step = value as Partial<Step>;
  if (
    typeof step.id !== "string" ||
    step.id.length === 0 ||
    typeof step.type !== "string" ||
    !Object.hasOwn(definitions, step.type) ||
    typeof step.name !== "string" ||
    typeof step.enabled !== "boolean" ||
    typeof step.value !== "number" ||
    !Number.isFinite(step.value)
  )
    return false;
  const { min, max } = definitions[step.type];
  return step.value >= min && step.value <= max;
}

/** Longest side of the downscaled previews the editors render. */
export const PREVIEW_MAX_SIZE = 800;

/** Preview dimensions for an image, matching the renderer's downscale. */
export function previewSize(width: number, height: number) {
  const scale = Math.min(
    1,
    PREVIEW_MAX_SIZE / width,
    PREVIEW_MAX_SIZE / height,
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function processPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  steps: Step[],
) {
  const data = new Uint8ClampedArray(source);
  // Grain is seeded on the preview grid so a full-resolution export shows the
  // same grain, scaled up, as the preview it was edited against.
  const grid = previewSize(width, height);
  for (const step of steps) {
    if (!step.enabled || step.value === 0) continue;
    const v = step.value;
    for (let i = 0; i < data.length; i += 4) {
      let r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      switch (step.type) {
        case "exposure": {
          const f = 2 ** v;
          r *= f;
          g *= f;
          b *= f;
          break;
        }
        case "contrast": {
          const f = (100 + v) / (100 - v * 0.95);
          r = f * (r - 128) + 128;
          g = f * (g - 128) + 128;
          b = f * (b - 128) + 128;
          break;
        }
        case "temperature":
          r += v * 0.65;
          g += v * 0.12;
          b -= v * 0.65;
          break;
        case "saturation": {
          const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const f = 1 + v / 100;
          r = l + (r - l) * f;
          g = l + (g - l) * f;
          b = l + (b - l) * f;
          break;
        }
        case "grain": {
          const p = i / 4;
          const gx = Math.min(
            grid.width - 1,
            Math.floor(((p % width) * grid.width) / width),
          );
          const gy = Math.min(
            grid.height - 1,
            Math.floor((Math.floor(p / width) * grid.height) / height),
          );
          const cell = (gy * grid.width + gx) * 4;
          const seed = Math.sin(cell * 12.9898 + 78.233) * 43758.5453;
          const noise = (seed - Math.floor(seed) - 0.5) * v * 0.65;
          r += noise;
          g += noise;
          b += noise;
          break;
        }
        case "vignette": {
          const p = i / 4,
            x = (p % width) / width - 0.5,
            y = Math.floor(p / width) / height - 0.5;
          const f = 1 - Math.min(1, ((x * x + y * y) * v) / 60);
          r *= f;
          g *= f;
          b *= f;
          break;
        }
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }
  return data;
}

export function histogramBins(pixels: Uint8ClampedArray): number[][] {
  const bins = Array.from({ length: 3 }, () => new Array<number>(64).fill(0));
  for (let i = 0; i < pixels.length; i += 16)
    for (let c = 0; c < 3; c++) bins[c][Math.floor(pixels[i + c] / 4)]++;
  return bins;
}
