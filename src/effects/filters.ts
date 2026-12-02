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
