const clamp = (v: number, hi: number) => (v < 0 ? 0 : v > hi ? hi : v);

function blurAxis(
  src: Uint8ClampedArray,
  dst: Uint8ClampedArray,
  width: number,
  height: number,
  r: number,
  horizontal: boolean,
) {
  const outer = horizontal ? height : width;
  const inner = horizontal ? width : height;
  const span = r * 2 + 1;
  const idx = (o: number, i: number) =>
    (horizontal ? o * width + i : i * width + o) * 4;

  for (let o = 0; o < outer; o++) {
    let sr = 0, sg = 0, sb = 0;
    for (let d = -r; d <= r; d++) {
      const k = idx(o, clamp(d, inner - 1));
      sr += src[k];
      sg += src[k + 1];
      sb += src[k + 2];
    }
    for (let i = 0; i < inner; i++) {
      const k = idx(o, i);
      dst[k] = sr / span;
      dst[k + 1] = sg / span;
      dst[k + 2] = sb / span;
      dst[k + 3] = src[k + 3];
      const rk = idx(o, clamp(i - r, inner - 1));
      const ak = idx(o, clamp(i + r + 1, inner - 1));
      sr += src[ak] - src[rk];
      sg += src[ak + 1] - src[rk + 1];
      sb += src[ak + 2] - src[rk + 2];
    }
  }
}

export function motionBlurRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray<ArrayBuffer> {
  const r = Math.max(0, Math.round(radius));
  const out = new Uint8ClampedArray(src.length);
  if (r === 0 || !width || !height) {
    out.set(src);
    return out;
  }
  blurAxis(src, out, width, height, r, true);
  return out;
}

export function boxBlurRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray<ArrayBuffer> {
  const r = Math.max(0, Math.round(radius));
  const out = new Uint8ClampedArray(src.length);
  if (r === 0 || !width || !height) {
    out.set(src);
    return out;
  }
  const tmp = new Uint8ClampedArray(src.length);
  blurAxis(src, tmp, width, height, r, true);
  blurAxis(tmp, out, width, height, r, false);
  return out;
}

export function gaussianBlurRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray<ArrayBuffer> {
  if (radius < 0.5) return new Uint8ClampedArray(src);
  const p = Math.max(1, Math.round(radius * 0.6));
  const b1 = boxBlurRGBA(src, width, height, p);
  const b2 = boxBlurRGBA(b1, width, height, p);
  return boxBlurRGBA(b2, width, height, Math.max(1, Math.round(radius * 0.5)));
}

export function pixelizeRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize: number,
): Uint8ClampedArray<ArrayBuffer> {
  const size = Math.max(1, Math.round(blockSize));
  const out = new Uint8ClampedArray(src);
  if (size <= 1) return out;
  for (let by = 0; by < height; by += size) {
    const yEnd = Math.min(height, by + size);
    for (let bx = 0; bx < width; bx += size) {
      const xEnd = Math.min(width, bx + size);
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const i = (y * width + x) * 4;
          sr += src[i]; sg += src[i + 1]; sb += src[i + 2]; n++;
        }
      }
      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const i = (y * width + x) * 4;
          out[i] = sr / n; out[i + 1] = sg / n; out[i + 2] = sb / n;
        }
      }
    }
  }
  return out;
}

export function luminanceSampler(
  src: Uint8ClampedArray,
  width: number,
  height: number,
) {
  const lum = new Float32Array(width * height);
  for (let p = 0; p < lum.length; p++) {
    const i = p * 4;
    lum[p] = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2];
  }
  return (x: number, y: number) =>
    lum[clamp(y, height - 1) * width + clamp(x, width - 1)];
}

export function sobelMagnitude(
  src: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const at = luminanceSampler(src, width, height);
  const mag = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx =
        -at(x - 1, y - 1) + at(x + 1, y - 1) - 2 * at(x - 1, y) +
        2 * at(x + 1, y) - at(x - 1, y + 1) + at(x + 1, y + 1);
      const gy =
        -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) +
        at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
      mag[y * width + x] = Math.min(255, Math.hypot(gx, gy) * 0.5);
    }
  }
  return mag;
}

export function sampleBilinear(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  fx: number,
  fy: number,
): [number, number, number] {
  const x = clamp(fx, width - 1);
  const y = clamp(fy, height - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1), y1 = Math.min(height - 1, y0 + 1);
  const tx = x - x0, ty = y - y0;
  const i00 = (y0 * width + x0) * 4, i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4, i11 = (y1 * width + x1) * 4;
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty, w11 = tx * ty;
  return [
    src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11,
    src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11,
    src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11,
  ];
}

function cubicKernel(x: number): number {
  const ax = Math.abs(x);
  if (ax >= 2) return 0;
  if (ax < 1) return (1.5 * ax - 2.5) * ax * ax + 1;
  return ((-0.5 * ax + 2.5) * ax - 4) * ax + 2;
}

function lanczos3Kernel(x: number): number {
  const ax = Math.abs(x);
  if (ax === 0) return 1;
  if (ax >= 3) return 0;
  const pix = Math.PI * ax;
  return (Math.sin(pix) / pix) * (Math.sin(pix / 3) / (pix / 3));
}

function linearKernel(x: number): number {
  const ax = Math.abs(x);
  return ax < 1 ? 1 - ax : 0;
}

export function scaleImageRGBA(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
  interpolation: "none" | "linear" | "cubic" | "lanczos",
): Uint8ClampedArray<ArrayBuffer> {
  const outW = Math.max(1, Math.round(dstW));
  const outH = Math.max(1, Math.round(dstH));
  if (outW === srcW && outH === srcH) {
    return new Uint8ClampedArray(src);
  }
  const out = new Uint8ClampedArray(outW * outH * 4);

  if (interpolation === "none") {
    for (let y = 0; y < outH; y++) {
      const sy = Math.min(srcH - 1, Math.floor(((y + 0.5) * srcH) / outH));
      for (let x = 0; x < outW; x++) {
        const sx = Math.min(srcW - 1, Math.floor(((x + 0.5) * srcW) / outW));
        const si = (sy * srcW + sx) * 4;
        const di = (y * outW + x) * 4;
        out[di] = src[si];
        out[di + 1] = src[si + 1];
        out[di + 2] = src[si + 2];
        out[di + 3] = src[si + 3];
      }
    }
    return out;
  }

  const kernel =
    interpolation === "linear"
      ? linearKernel
      : interpolation === "lanczos"
        ? lanczos3Kernel
        : cubicKernel;
  const baseRadius =
    interpolation === "linear" ? 1 : interpolation === "lanczos" ? 3 : 2;

  // Separable premultiplied RGBA pass: horizontal (srcW -> outW), then vertical (srcH -> outH).
  const tmp = new Float32Array(outW * srcH * 4);
  const scaleX = srcW / outW;
  const supportX = scaleX > 1 ? baseRadius * scaleX : baseRadius;
  const invScaleX = scaleX > 1 ? 1 / scaleX : 1;

  for (let x = 0; x < outW; x++) {
    const center = (x + 0.5) * scaleX - 0.5;
    const left = Math.max(0, Math.floor(center - supportX));
    const right = Math.min(srcW - 1, Math.ceil(center + supportX));
    const count = right - left + 1;
    const weights = new Float32Array(count);
    let wSum = 0;
    for (let i = 0; i < count; i++) {
      const w = kernel((left + i - center) * invScaleX);
      weights[i] = w;
      wSum += w;
    }
    if (wSum === 0) {
      weights[0] = 1;
      wSum = 1;
    }
    const invSum = 1 / wSum;
    for (let i = 0; i < count; i++) weights[i] *= invSum;

    for (let y = 0; y < srcH; y++) {
      let r = 0, g = 0, b = 0, a = 0;
      const rowOffset = y * srcW;
      for (let i = 0; i < count; i++) {
        const w = weights[i];
        const si = (rowOffset + left + i) * 4;
        const alpha = src[si + 3] / 255;
        r += src[si] * alpha * w;
        g += src[si + 1] * alpha * w;
        b += src[si + 2] * alpha * w;
        a += alpha * w;
      }
      const ti = (y * outW + x) * 4;
      tmp[ti] = r;
      tmp[ti + 1] = g;
      tmp[ti + 2] = b;
      tmp[ti + 3] = a;
    }
  }

  const scaleY = srcH / outH;
  const supportY = scaleY > 1 ? baseRadius * scaleY : baseRadius;
  const invScaleY = scaleY > 1 ? 1 / scaleY : 1;

  for (let y = 0; y < outH; y++) {
    const center = (y + 0.5) * scaleY - 0.5;
    const top = Math.max(0, Math.floor(center - supportY));
    const bottom = Math.min(srcH - 1, Math.ceil(center + supportY));
    const count = bottom - top + 1;
    const weights = new Float32Array(count);
    let wSum = 0;
    for (let i = 0; i < count; i++) {
      const w = kernel((top + i - center) * invScaleY);
      weights[i] = w;
      wSum += w;
    }
    if (wSum === 0) {
      weights[0] = 1;
      wSum = 1;
    }
    const invSum = 1 / wSum;
    for (let i = 0; i < count; i++) weights[i] *= invSum;

    for (let x = 0; x < outW; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = 0; i < count; i++) {
        const w = weights[i];
        const ti = ((top + i) * outW + x) * 4;
        r += tmp[ti] * w;
        g += tmp[ti + 1] * w;
        b += tmp[ti + 2] * w;
        a += tmp[ti + 3] * w;
      }
      const di = (y * outW + x) * 4;
      const clampedA = a < 0 ? 0 : a > 1 ? 1 : a;
      if (clampedA <= 1e-6) {
        out[di] = 0;
        out[di + 1] = 0;
        out[di + 2] = 0;
        out[di + 3] = 0;
      } else {
        out[di] = Math.round(r / clampedA);
        out[di + 1] = Math.round(g / clampedA);
        out[di + 2] = Math.round(b / clampedA);
        out[di + 3] = Math.round(clampedA * 255);
      }
    }
  }

  return out;
}

export function cropToContentRGBA(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  mode: "auto" | "alpha" | "color",
  padding: number,
): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { data: new Uint8ClampedArray(src), width, height };
  }

  const cornerIndices = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];
  const transparentCorners = cornerIndices.filter((idx) => src[idx + 3] === 0).length;
  const trimAlpha =
    mode === "alpha" || (mode === "auto" && transparentCorners > 0);

  const bgR = src[0];
  const bgG = src[1];
  const bgB = src[2];
  const bgA = src[3];

  const isContent = (idx: number): boolean => {
    if (trimAlpha) return src[idx + 3] > 0;
    return (
      Math.abs(src[idx] - bgR) > 1 ||
      Math.abs(src[idx + 1] - bgG) > 1 ||
      Math.abs(src[idx + 2] - bgB) > 1 ||
      Math.abs(src[idx + 3] - bgA) > 1
    );
  };

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (isContent(idx)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { data: new Uint8ClampedArray(src), width, height };
  }

  const pad = Math.max(0, Math.round(padding));
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(width - 1, maxX + pad);
  const y1 = Math.min(height - 1, maxY + pad);
  const outW = x1 - x0 + 1;
  const outH = y1 - y0 + 1;

  if (outW === width && outH === height) {
    return { data: new Uint8ClampedArray(src), width, height };
  }

  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < outH; y++) {
    const srcStart = ((y0 + y) * width + x0) * 4;
    const dstStart = y * outW * 4;
    out.set(src.subarray(srcStart, srcStart + outW * 4), dstStart);
  }
  return { data: out, width: outW, height: outH };
}
