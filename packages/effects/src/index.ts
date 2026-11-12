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
export function processPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  steps: Step[],
) {
  const data = new Uint8ClampedArray(source);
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
          const seed = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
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
