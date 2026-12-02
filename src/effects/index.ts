import {
  DEFAULT_EXPORT_CONFIG,
  definitions,
  previewSize,
  type Step,
} from "./catalog";
import {
  boxBlurRGBA,
  cropToContentRGBA,
  gaussianBlurRGBA,
  luminanceSampler,
  motionBlurRGBA,
  pixelizeRGBA,
  sampleBilinear,
  scaleImageRGBA,
  sobelMagnitude,
} from "./filters";

export {
  DEFAULT_EXPORT_CONFIG,
  EFFECT_CATEGORIES,
  PREVIEW_MAX_SIZE,
  createDefaultExportConfig,
  definitions,
  effectGroups,
  isValidStep,
  previewSize,
  stepExtraKey,
  type BlendMode,
  type CropMode,
  type EffectCategory,
  type EffectDefinition,
  type ExportFormat,
  type ExportMetadataConfig,
  type ExportStepConfig,
  type InterpolationMode,
  type Operation,
  type ResolutionUnit,
  type Step,
  type ThresholdChannel,
} from "./catalog";

export type ImageProcessOptions = {
  preview?: boolean;
  sourceWidth?: number;
  sourceHeight?: number;
};

export type ImageProcessResult = {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
  logicalWidth: number;
  logicalHeight: number;
  resolutionDpi?: number;
};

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

function parseHexColor(hex: string | undefined, fallback = "#ffffff"): [number, number, number] {
  const valid = hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
  return [
    parseInt(valid.slice(1, 3), 16),
    parseInt(valid.slice(3, 5), 16),
    parseInt(valid.slice(5, 7), 16),
  ];
}

function flattenTransparency(
  data: Uint8ClampedArray,
  bgHex: string | undefined,
): void {
  const [br, bg, bb] = parseHexColor(bgHex, "#ffffff");
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    data[i] = Math.round(data[i] * a + br * (1 - a));
    data[i + 1] = Math.round(data[i + 1] * a + bg * (1 - a));
    data[i + 2] = Math.round(data[i + 2] * a + bb * (1 - a));
    data[i + 3] = 255;
  }
}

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

export function processImage(
  source: Uint8ClampedArray,
  initialWidth: number,
  initialHeight: number,
  steps: readonly Step[],
  options: ImageProcessOptions = {},
): ImageProcessResult {
  let data = new Uint8ClampedArray(source);
  let width = initialWidth;
  let height = initialHeight;
  let logicalWidth = options.sourceWidth ?? initialWidth;
  let logicalHeight = options.sourceHeight ?? initialHeight;
  let resolutionDpi: number | undefined;
  const isPreview = options.preview === true;

  for (const step of steps) {
    const def = definitions[step.type];
    if (!step.enabled || (def.neutral !== null && step.value === def.neutral)) continue;
    const v = step.value;
    const t = v / 100;

    if (step.type === "scale_image") {
      const targetW = Math.max(1, Math.round(v));
      const lockAspect = step.lockAspect !== false;
      const targetH = lockAspect
        ? Math.max(1, Math.round((logicalHeight * targetW) / Math.max(1, logicalWidth)))
        : Math.max(1, Math.round(step.targetHeight ?? logicalHeight));

      if (step.resolution && step.resolution > 0) {
        resolutionDpi =
          step.resolutionUnit === "ppmm"
            ? step.resolution * 25.4
            : step.resolution;
      }

      const renderSize = isPreview ? previewSize(targetW, targetH) : { width: targetW, height: targetH };
      data = scaleImageRGBA(
        data,
        width,
        height,
        renderSize.width,
        renderSize.height,
        step.interpolation ?? "cubic",
      );
      width = renderSize.width;
      height = renderSize.height;
      logicalWidth = targetW;
      logicalHeight = targetH;
      continue;
    }

    if (step.type === "crop_to_content") {
      const scaleFactor = width > 0 ? logicalWidth / width : 1;
      const padInBuffer = isPreview ? Math.round(v / Math.max(1, scaleFactor)) : v;
      const prevW = width;
      const prevH = height;
      const cropped = cropToContentRGBA(
        data,
        width,
        height,
        step.cropMode ?? "auto",
        padInBuffer,
      );
      data = cropped.data;
      width = cropped.width;
      height = cropped.height;
      if (isPreview) {
        logicalWidth = Math.max(1, Math.round((logicalWidth * width) / Math.max(1, prevW)));
        logicalHeight = Math.max(1, Math.round((logicalHeight * height) / Math.max(1, prevH)));
      } else {
        logicalWidth = width;
        logicalHeight = height;
      }
      continue;
    }

    if (step.type === "export") {
      const cfg = step.exportConfig ?? DEFAULT_EXPORT_CONFIG;
      if (
        cfg.format === "image/jpeg" ||
        (cfg.format === "image/png" && !cfg.pngTransparency)
      ) {
        flattenTransparency(data, cfg.backgroundColor);
      }
      continue;
    }

    const grid = previewSize(width, height);
    const scale = Math.max(1, width / grid.width);
    const gridCell = (p: number) => {
      const gx = Math.min(grid.width - 1, Math.floor(((p % width) * grid.width) / width));
      const gy = Math.min(grid.height - 1, Math.floor((Math.floor(p / width) * grid.height) / height));
      return gy * grid.width + gx;
    };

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
      const [cr255, cg255, cb255] = parseHexColor(step.color, "#ffffff");
      const cr = cr255 / 255;
      const cg = cg255 / 255;
      const cb = cb255 / 255;
      const t1 = Math.max(0, Math.min(1, v / 100));
      const t2 = Math.max(t1, Math.min(1, (step.alphaThreshold ?? 100) / 100));
      const op = Math.max(0, Math.min(1, (step.opacity ?? 100) / 100));
      const blendMode = step.blendMode ?? "replace";
      const chAlpha = (p: number, c: number) => {
        const d = Math.abs(p - c);
        if (d <= t1) return 0;
        if (d >= t2) return 1;
        const hi = Math.min(t2, p < c ? c : 1 - c);
        return d >= hi ? 1 : (d - t1) / Math.max(1e-6, hi - t1);
      };
      for (let i = 0; i < data.length; i += 4) {
        const srcR = data[i], srcG = data[i + 1], srcB = data[i + 2], srcA255 = data[i + 3];
        const r = srcR / 255, g = srcG / 255, b = srcB / 255;
        const a = Math.max(chAlpha(r, cr), chAlpha(g, cg), chAlpha(b, cb));
        let outR = srcR, outG = srcG, outB = srcB, outA255 = 0;
        if (a > 0) {
          if (a < 1) {
            outR = ((r - cr) / a + cr) * 255;
            outG = ((g - cg) / a + cg) * 255;
            outB = ((b - cb) / a + cb) * 255;
          }
          outA255 = Math.round(srcA255 * a);
        }
        if (blendMode === "normal") {
          const fa = (outA255 / 255) * op;
          const ba = srcA255 / 255;
          const finalA = fa + ba * (1 - fa);
          if (finalA <= 1e-6) {
            data[i + 3] = 0;
          } else {
            data[i] = (outR * fa + srcR * ba * (1 - fa)) / finalA;
            data[i + 1] = (outG * fa + srcG * ba * (1 - fa)) / finalA;
            data[i + 2] = (outB * fa + srcB * ba * (1 - fa)) / finalA;
            data[i + 3] = Math.round(finalA * 255);
          }
        } else if (op >= 1) {
          data[i] = outR;
          data[i + 1] = outG;
          data[i + 2] = outB;
          data[i + 3] = outA255;
        } else {
          data[i] = mix(srcR, outR, op);
          data[i + 1] = mix(srcG, outG, op);
          data[i + 2] = mix(srcB, outB, op);
          data[i + 3] = Math.round(mix(srcA255, outA255, op));
        }
      }
      continue;
    }

    if (step.type === "threshold_alpha") {
      const cutoff = Math.max(0, Math.min(1, v));
      for (let i = 0; i < data.length; i += 4) {
        data[i + 3] = data[i + 3] / 255 > cutoff ? 255 : 0;
      }
      continue;
    }

    if (step.type === "brightness_contrast") {
      const bNorm = (step.brightness ?? 0) / 254;
      const cNorm = v / 127;
      const slant = cNorm >= 1 ? 1000 : Math.tan(((cNorm + 1) * Math.PI) / 4);
      const mapCh = (ch: number) => {
        let u = ch / 255;
        if (bNorm < 0) u = u * (1 + bNorm);
        else if (bNorm > 0) u = u + (1 - u) * bNorm;
        u = (u - 0.5) * slant + 0.5;
        return Math.round(u * 255);
      };
      for (let i = 0; i < data.length; i += 4) {
        data[i] = mapCh(data[i]);
        data[i + 1] = mapCh(data[i + 1]);
        data[i + 2] = mapCh(data[i + 2]);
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
    const thresholdHigh = step.thresholdHigh ?? 255;
    const thresholdChannel = step.channel ?? "luma";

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
        case "threshold": {
          let ch: number;
          switch (thresholdChannel) {
            case "value": ch = Math.max(r, g, b); break;
            case "red": ch = r; break;
            case "green": ch = g; break;
            case "blue": ch = b; break;
            case "alpha": ch = data[i + 3]; break;
            default: ch = luma(r, g, b); break;
          }
          const out = ch >= v && ch <= thresholdHigh ? 255 : 0;
          r = out; g = out; b = out;
          break;
        }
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
  return { data, width, height, logicalWidth, logicalHeight, resolutionDpi };
}

export function processPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  steps: Step[],
) {
  return processImage(source, width, height, steps).data;
}

export function histogramBins(pixels: Uint8ClampedArray): number[][] {
  const bins = Array.from({ length: 3 }, () => new Array<number>(64).fill(0));
  for (let i = 0; i < pixels.length; i += 16)
    for (let c = 0; c < 3; c++) bins[c][Math.floor(pixels[i + c] / 4)]++;
  return bins;
}
