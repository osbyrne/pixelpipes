import { definitions, previewSize, type Step } from "./catalog";
import {
  boxBlurRGBA,
  gaussianBlurRGBA,
  luminanceSampler,
  motionBlurRGBA,
  pixelizeRGBA,
  sampleBilinear,
  sobelMagnitude,
} from "./filters";

export {
  EFFECT_CATEGORIES,
  PREVIEW_MAX_SIZE,
  definitions,
  effectGroups,
  isValidStep,
  previewSize,
  type EffectCategory,
  type EffectDefinition,
  type Operation,
  type Step,
} from "./catalog";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(
  (v) => ((v + 0.5) / 16) * 255,
);
const luma = (r: number, g: number, b: number) =>
  0.2126 * r + 0.7152 * g + 0.0722 * b;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const quant = (v: number, levels: number) =>
  (Math.round((v / 255) * levels) / levels) * 255;
const hash = (n: number) => {
  const s = Math.sin(n) * 43758.5453;
  return s - Math.floor(s) - 0.5;
};

function blendGray(
  data: Uint8ClampedArray,
  t: number,
  fn: (p: number, x: number, y: number) => number,
  width: number,
  height: number,
) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const i = p * 4;
      const v = fn(p, x, y);
      data[i] = mix(data[i], v, t);
      data[i + 1] = mix(data[i + 1], v, t);
      data[i + 2] = mix(data[i + 2], v, t);
    }
  }
}

export function processPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  steps: Step[],
) {
  let data = new Uint8ClampedArray(source);
  const grid = previewSize(width, height);
  const scale = Math.max(1, width / grid.width);
  const gridCell = (p: number) => {
    const gx = Math.min(grid.width - 1, Math.floor(((p % width) * grid.width) / width));
    const gy = Math.min(grid.height - 1, Math.floor((Math.floor(p / width) * grid.height) / height));
    return gy * grid.width + gx;
  };

  for (const step of steps) {
    const def = definitions[step.type];
    if (!step.enabled || (def.neutral !== null && step.value === def.neutral)) continue;
    const v = step.value;
    const t = v / 100;

    switch (step.type) {
      case "box_blur":
        data = boxBlurRGBA(data, width, height, v * scale);
        continue;
      case "gaussian_blur":
        data = gaussianBlurRGBA(data, width, height, v * scale);
        continue;
      case "motion_blur":
        data = motionBlurRGBA(data, width, height, v * scale);
        continue;
      case "pixelize":
        data = pixelizeRGBA(data, width, height, v * scale);
        continue;
      case "sharpen":
      case "clarity": {
        const isClarity = step.type === "clarity";
        const blur = gaussianBlurRGBA(data, width, height, (isClarity ? 6 : 1.5) * scale);
        const amt = t * (isClarity ? 1.15 : 2.2);
        for (let i = 0; i < data.length; i += 4) {
          const k = isClarity
            ? amt * (0.4 + 0.6 * (1 - Math.abs((luma(data[i], data[i + 1], data[i + 2]) / 255) * 2 - 1)))
            : amt;
          data[i] += (data[i] - blur[i]) * k;
          data[i + 1] += (data[i + 1] - blur[i + 1]) * k;
          data[i + 2] += (data[i + 2] - blur[i + 2]) * k;
        }
        continue;
      }
      case "dehaze": {
        const low = gaussianBlurRGBA(data, width, height, 10 * scale);
        const gain = 1 + t * 0.42;
        const sat = 1 + t * 0.2;
        for (let i = 0; i < data.length; i += 4) {
          const haze = Math.min(low[i], low[i + 1], low[i + 2]) * 0.35 * t;
          const r = (data[i] - haze) * gain, g = (data[i + 1] - haze) * gain, b = (data[i + 2] - haze) * gain;
          const l = luma(r, g, b);
          data[i] = mix(l, r, sat); data[i + 1] = mix(l, g, sat); data[i + 2] = mix(l, b, sat);
        }
        continue;
      }
      case "sobel": {
        const mag = sobelMagnitude(data, width, height);
        blendGray(data, t, (p) => mag[p], width, height);
        continue;
      }
      case "laplace": {
        const at = luminanceSampler(data, width, height);
        blendGray(
          data,
          t,
          (_, x, y) => Math.min(255, Math.abs(4 * at(x, y) - at(x - 1, y) - at(x + 1, y) - at(x, y - 1) - at(x, y + 1)) * 2.5),
          width,
          height,
        );
        continue;
      }
      case "emboss": {
        const at = luminanceSampler(data, width, height);
        blendGray(
          data,
          t,
          (_, x, y) =>
            128 - 2 * at(x - 1, y - 1) - at(x, y - 1) - at(x - 1, y) +
            at(x + 1, y) + at(x, y + 1) + 2 * at(x + 1, y + 1),
          width,
          height,
        );
        continue;
      }
      case "dog": {
        const inner = gaussianBlurRGBA(data, width, height, 1 * scale);
        const outer = gaussianBlurRGBA(data, width, height, 3.5 * scale);
        blendGray(
          data,
          t,
          (p) => {
            const i = p * 4;
            return 255 - Math.min(255, (Math.abs(inner[i] - outer[i]) + Math.abs(inner[i + 1] - outer[i + 1]) + Math.abs(inner[i + 2] - outer[i + 2])) * 1.6);
          },
          width,
          height,
        );
        continue;
      }
      case "cartoon":
      case "oilify": {
        const isCartoon = step.type === "cartoon";
        const smooth = isCartoon
          ? gaussianBlurRGBA(data, width, height, 2 * scale)
          : boxBlurRGBA(data, width, height, Math.max(1, Math.round((1 + t * 4) * scale)));
        const edges = isCartoon ? sobelMagnitude(data, width, height) : null;
        const levels = isCartoon ? 6 : Math.max(4, Math.round(14 - t * 8));
        for (let p = 0; p < width * height; p++) {
          const i = p * 4;
          const ink = edges && edges[p] > 38 ? Math.max(0, 1 - (edges[p] - 38) / 55) : 1;
          data[i] = mix(data[i], quant(smooth[i], levels) * ink, t);
          data[i + 1] = mix(data[i + 1], quant(smooth[i + 1], levels) * ink, t);
          data[i + 2] = mix(data[i + 2], quant(smooth[i + 2], levels) * ink, t);
        }
        continue;
      }
      case "chromatic": {
        const shift = v * scale, cx = width * 0.5, out = new Uint8ClampedArray(data);
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const dx = ((x - cx) / Math.max(1, cx)) * shift;
            const i = (y * width + x) * 4;
            out[i] = sampleBilinear(data, width, height, x + dx, y)[0];
            out[i + 2] = sampleBilinear(data, width, height, x - dx, y)[2];
          }
        }
        data = out;
        continue;
      }
      case "swirl":
      case "wave": {
        const out = new Uint8ClampedArray(data);
        const cx = width * 0.5, cy = height * 0.5, maxR = Math.min(cx, cy);
        const angle = (v * Math.PI) / 180;
        const amp = t * 14 * scale, freq = (Math.PI * 8) / Math.max(1, height);
        for (let y = 0; y < height; y++) {
          const waveX = Math.sin(y * freq) * amp;
          for (let x = 0; x < width; x++) {
            let sx = x, sy = y;
            if (step.type === "swirl") {
              const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
              if (d >= maxR || maxR <= 0) continue;
              const th = (1 - d / maxR) ** 2 * angle;
              sx = cx + dx * Math.cos(th) - dy * Math.sin(th);
              sy = cy + dx * Math.sin(th) + dy * Math.cos(th);
            } else {
              sx = x + waveX;
              sy = y + Math.cos(x * freq) * amp * 0.5;
            }
            const [r, g, b] = sampleBilinear(data, width, height, sx, sy);
            const i = (y * width + x) * 4;
            out[i] = r; out[i + 1] = g; out[i + 2] = b;
          }
        }
        data = out;
        continue;
      }
    }

    if (step.type === "color_to_alpha") {
      const hex = step.color && /^#[0-9a-fA-F]{6}$/.test(step.color) ? step.color : "#ffffff";
      const cr = parseInt(hex.slice(1, 3), 16) / 255;
      const cg = parseInt(hex.slice(3, 5), 16) / 255;
      const cb = parseInt(hex.slice(5, 7), 16) / 255;
      const t1 = Math.max(0, Math.min(1, v / 100));
      const t2 = Math.max(t1, Math.min(1, (step.alphaThreshold ?? 100) / 100));
      const chAlpha = (p: number, c: number) => {
        const d = Math.abs(p - c);
        if (d <= t1) return 0;
        if (d >= t2) return 1;
        const hi = Math.min(t2, p < c ? c : 1 - c);
        return d >= hi ? 1 : (d - t1) / Math.max(1e-6, hi - t1);
      };
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
        const a = Math.max(chAlpha(r, cr), chAlpha(g, cg), chAlpha(b, cb));
        if (a <= 0) {
          data[i + 3] = 0;
        } else {
          if (a < 1) {
            data[i] = ((r - cr) / a + cr) * 255;
            data[i + 1] = ((g - cg) / a + cg) * 255;
            data[i + 2] = ((b - cb) / a + cb) * 255;
          }
          data[i + 3] = Math.round(data[i + 3] * a);
        }
      }
      continue;
    }

    const rad = (v * Math.PI) / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const hueM = step.type === "hue" ? [
      0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
      0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.14,  0.072 - cos * 0.072 - sin * 0.283,
      0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072,
    ] : null;
    const gammaInv = step.type === "gamma" ? 1 / v : 1;

    for (let i = 0; i < data.length; i += 4) {
      let r = data[i], g = data[i + 1], b = data[i + 2];
      switch (step.type) {
        case "exposure": { const f = 2 ** v; r *= f; g *= f; b *= f; break; }
        case "brightness": { const d = v * 1.8; r += d; g += d; b += d; break; }
        case "contrast": { const f = (100 + v) / (100 - v * 0.95); r = f * (r - 128) + 128; g = f * (g - 128) + 128; b = f * (b - 128) + 128; break; }
        case "gamma": r = 255 * (r / 255) ** gammaInv; g = 255 * (g / 255) ** gammaInv; b = 255 * (b / 255) ** gammaInv; break;
        case "shadows":
        case "highlights": {
          const lum = luma(r, g, b) / 255;
          const d = v * 1.4 * (step.type === "shadows" ? (1 - lum) ** 2 : lum ** 2);
          r += d; g += d; b += d;
          break;
        }
        case "temperature": r += v * 0.65; g += v * 0.12; b -= v * 0.65; break;
        case "tint": r += v * 0.4; g -= v * 0.55; b += v * 0.4; break;
        case "saturation": { const l = luma(r, g, b), f = 1 + t; r = mix(l, r, f); g = mix(l, g, f); b = mix(l, b, f); break; }
        case "vibrance": {
          const amt = (((Math.abs(Math.max(r, g, b) - (r + g + b) / 3) * 2) / 255) * -v) / 100;
          const l = luma(r, g, b), f = Math.max(0, 1 + t + amt * 0.65);
          r = mix(l, r, f); g = mix(l, g, f); b = mix(l, b, f);
          break;
        }
        case "desaturate": { const l = luma(r, g, b); r = mix(r, l, t); g = mix(g, l, t); b = mix(b, l, t); break; }
        case "hue": {
          const m = hueM!;
          const nr = r * m[0] + g * m[1] + b * m[2], ng = r * m[3] + g * m[4] + b * m[5], nb = r * m[6] + g * m[7] + b * m[8];
          r = nr; g = ng; b = nb;
          break;
        }
        case "sepia": {
          const sr = r * 0.393 + g * 0.769 + b * 0.189, sg = r * 0.349 + g * 0.686 + b * 0.168, sb = r * 0.272 + g * 0.534 + b * 0.131;
          r = mix(r, sr, t); g = mix(g, sg, t); b = mix(b, sb, t);
          break;
        }
        case "invert": r = mix(r, 255 - r, t); g = mix(g, 255 - g, t); b = mix(b, 255 - b, t); break;
        case "posterize": { const lv = Math.max(2, Math.round(v)) - 1; r = quant(r, lv); g = quant(g, lv); b = quant(b, lv); break; }
        case "threshold": { const out = luma(r, g, b) >= v ? 255 : 0; r = out; g = out; b = out; break; }
        case "solarize": { const c = 255 * (1 - t * 0.8); if (r > c) r = 255 - r; if (g > c) g = 255 - g; if (b > c) b = 255 - b; break; }
        case "halftone": {
          const cell = gridCell(i / 4);
          const bx = Math.floor((cell % grid.width) / 2) & 3;
          const by = Math.floor(Math.floor(cell / grid.width) / 2) & 3;
          const dot = luma(r, g, b) > BAYER[by * 4 + bx] ? 255 : 18;
          r = mix(r, dot, t); g = mix(g, dot, t); b = mix(b, dot, t);
          break;
        }
        case "grain": {
          const n = hash(gridCell(i / 4) * 4 * 12.9898 + 78.233) * v * 0.65;
          r += n; g += n; b += n;
          break;
        }
        case "rgb_noise": {
          const c = gridCell(i / 4), amp = v * 1.1;
          r += hash(c * 12.9898 + 1.23) * amp;
          g += hash(c * 78.233 + 4.56) * amp;
          b += hash(c * 37.719 + 7.89) * amp;
          break;
        }
        case "vignette": {
          const p = i / 4, x = (p % width) / width - 0.5, y = Math.floor(p / width) / height - 0.5;
          const f = 1 - Math.min(1, ((x * x + y * y) * v) / 60);
          r *= f; g *= f; b *= f;
          break;
        }
      }
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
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
