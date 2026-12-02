import {
  DEFAULT_EXPORT_CONFIG,
  type ExportFormat,
  type ExportMetadataConfig,
  type ExportStepConfig,
} from "../effects";

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, value: number) {
  buf[offset] = (value >>> 24) & 0xff;
  buf[offset + 1] = (value >>> 16) & 0xff;
  buf[offset + 2] = (value >>> 8) & 0xff;
  buf[offset + 3] = value & 0xff;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeU32BE(chunk, 8 + data.length, crc);
  return chunk;
}

/** Wraps raw bytes in a valid RFC 1950 zlib stream using uncompressed stored blocks (compression level 0). */
function zlibStored(raw: Uint8Array): Uint8Array {
  const MAX_BLOCK = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / MAX_BLOCK));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  // Zlib header: CM=8 (deflate), CINFO=7 (32K), FLEVEL=0, FCHECK makes (CMF*256+FLG) % 31 === 0
  out[0] = 0x78;
  out[1] = 0x01;
  let dst = 2;
  let src = 0;
  for (let b = 0; b < blockCount; b++) {
    const remaining = raw.length - src;
    const len = Math.min(MAX_BLOCK, remaining);
    const isFinal = b === blockCount - 1 ? 1 : 0;
    out[dst++] = isFinal; // BFINAL=isFinal, BTYPE=00 (stored)
    out[dst++] = len & 0xff;
    out[dst++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    out[dst++] = nlen & 0xff;
    out[dst++] = (nlen >>> 8) & 0xff;
    if (len > 0) {
      out.set(raw.subarray(src, src + len), dst);
      dst += len;
      src += len;
    }
  }
  writeU32BE(out, dst, adler32(raw));
  return out;
}

async function zlibDeflate(raw: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === "undefined") {
    return zlibStored(raw);
  }
  const stream = new CompressionStream("deflate");
  const writer = stream.writable.getWriter();
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const writePromise = writer.write(copy).then(() => writer.close());
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await writePromise;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function parseHexRgb(hex: string): [number, number, number] {
  const valid = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "#ffffff";
  return [
    parseInt(valid.slice(1, 3), 16),
    parseInt(valid.slice(3, 5), 16),
    parseInt(valid.slice(5, 7), 16),
  ];
}

export function extractPngChunks(
  bytes: Uint8Array,
  wantedTypes: readonly string[],
): { type: string; data: Uint8Array }[] {
  if (bytes.length < 8) return [];
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return [];
  }
  const wanted = new Set(wantedTypes);
  const found: { type: string; data: Uint8Array }[] = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length =
      ((bytes[offset] << 24) |
        (bytes[offset + 1] << 16) |
        (bytes[offset + 2] << 8) |
        bytes[offset + 3]) >>>
      0;
    if (offset + 12 + length > bytes.length) break;
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    if (wanted.has(type)) {
      found.push({
        type,
        data: bytes.slice(offset + 8, offset + 8 + length),
      });
    }
    offset += 12 + length;
    if (type === "IEND") break;
  }
  return found;
}

export type EncodePngOptions = {
  compressionLevel?: number;
  transparency?: boolean;
  backgroundColor?: string;
  resolutionDpi?: number;
  metadata?: Partial<ExportMetadataConfig>;
  sourcePngBytes?: Uint8Array;
};

export async function encodePng(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: EncodePngOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const compressionLevel = Math.max(
    0,
    Math.min(9, Math.round(options.compressionLevel ?? 6)),
  );
  const transparency = options.transparency !== false;
  const bpp = transparency ? 4 : 3;
  const colorType = transparency ? 6 : 2;
  const [bgR, bgG, bgB] = parseHexRgb(options.backgroundColor ?? "#ffffff");
  const metadata: ExportMetadataConfig = {
    ...DEFAULT_EXPORT_CONFIG.metadata,
    ...options.metadata,
  };

  // Build flat pixel rows (RGBA or flattened RGB).
  const stride = width * bpp;
  const rawRows = new Uint8Array(height * stride);
  if (transparency) {
    rawRows.set(rgba.subarray(0, height * stride));
  } else {
    let dst = 0;
    for (let i = 0; i < width * height * 4; i += 4) {
      const a = rgba[i + 3] / 255;
      rawRows[dst++] = Math.round(rgba[i] * a + bgR * (1 - a));
      rawRows[dst++] = Math.round(rgba[i + 1] * a + bgG * (1 - a));
      rawRows[dst++] = Math.round(rgba[i + 2] * a + bgB * (1 - a));
    }
  }

  // Apply PNG scanline filtering based on compression level:
  // 0..3 -> Filter 0 (None), 4..6 -> Filter 1 (Sub), 7..9 -> Filter 4 (Paeth)
  const filterType = compressionLevel <= 3 ? 0 : compressionLevel <= 6 ? 1 : 4;
  const scanlines = new Uint8Array(height * (stride + 1));

  for (let y = 0; y < height; y++) {
    const srcRow = y * stride;
    const dstRow = y * (stride + 1);
    scanlines[dstRow] = filterType;
    if (filterType === 0) {
      scanlines.set(rawRows.subarray(srcRow, srcRow + stride), dstRow + 1);
    } else if (filterType === 1) {
      for (let x = 0; x < stride; x++) {
        const cur = rawRows[srcRow + x];
        const left = x >= bpp ? rawRows[srcRow + x - bpp] : 0;
        scanlines[dstRow + 1 + x] = (cur - left) & 0xff;
      }
    } else {
      const prevRow = (y - 1) * stride;
      for (let x = 0; x < stride; x++) {
        const cur = rawRows[srcRow + x];
        const a = x >= bpp ? rawRows[srcRow + x - bpp] : 0;
        const b = y > 0 ? rawRows[prevRow + x] : 0;
        const c = y > 0 && x >= bpp ? rawRows[prevRow + x - bpp] : 0;
        scanlines[dstRow + 1 + x] = (cur - paethPredictor(a, b, c)) & 0xff;
      }
    }
  }

  const compressed =
    compressionLevel === 0
      ? zlibStored(scanlines)
      : await zlibDeflate(scanlines);

  const chunks: Uint8Array[] = [PNG_SIGNATURE];

  // IHDR
  const ihdr = new Uint8Array(13);
  writeU32BE(ihdr, 0, width);
  writeU32BE(ihdr, 4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = colorType;
  ihdr[10] = 0; // compression method
  ihdr[11] = 0; // filter method
  ihdr[12] = 0; // interlace
  chunks.push(makeChunk("IHDR", ihdr));

  const sourceChunks = options.sourcePngBytes
    ? extractPngChunks(options.sourcePngBytes, ["pHYs", "iCCP", "sRGB", "eXIf"])
    : [];

  // Color profile (sRGB or preserved source iCCP)
  if (metadata.keepColorProfile) {
    const iccp = sourceChunks.find((c) => c.type === "iCCP");
    if (iccp) {
      chunks.push(makeChunk("iCCP", iccp.data));
    } else {
      chunks.push(makeChunk("sRGB", new Uint8Array([0])));
    }
  }

  // Resolution (pHYs chunk: pixels per meter)
  if (metadata.keepResolution) {
    if (options.resolutionDpi && options.resolutionDpi > 0) {
      const ppm = Math.max(1, Math.round(options.resolutionDpi / 0.0254));
      const phys = new Uint8Array(9);
      writeU32BE(phys, 0, ppm);
      writeU32BE(phys, 4, ppm);
      phys[8] = 1; // meters
      chunks.push(makeChunk("pHYs", phys));
    } else {
      const srcPhys = sourceChunks.find((c) => c.type === "pHYs");
      if (srcPhys) chunks.push(makeChunk("pHYs", srcPhys.data));
    }
  }

  // EXIF metadata (preserve from source PNG when requested; strip when false)
  if (metadata.keepExif) {
    const exif = sourceChunks.find((c) => c.type === "eXIf");
    if (exif) chunks.push(makeChunk("eXIf", exif.data));
  }

  // Software tag
  if (metadata.keepSoftware) {
    const encoder = new TextEncoder();
    chunks.push(makeChunk("tEXt", encoder.encode("Software\0Pixelpipes")));
  }

  // IDAT
  chunks.push(makeChunk("IDAT", compressed));

  // IEND
  chunks.push(makeChunk("IEND", new Uint8Array(0)));

  const totalLen = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const result = new Uint8Array(new ArrayBuffer(totalLen));
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.byteLength;
  }
  return result;
}

/** Updates JPEG JFIF APP0 DPI density bytes when present. */
export function patchJpegResolution(
  bytes: Uint8Array,
  dpi: number,
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  out.set(bytes);
  if (
    out.length >= 18 &&
    out[0] === 0xff &&
    out[1] === 0xd8 &&
    out[2] === 0xff &&
    out[3] === 0xe0 &&
    out[6] === 0x4a && // 'J'
    out[7] === 0x46 && // 'F'
    out[8] === 0x49 && // 'I'
    out[9] === 0x46 && // 'F'
    out[10] === 0x00
  ) {
    const density = Math.max(1, Math.min(65535, Math.round(dpi)));
    out[13] = 1; // dots per inch
    out[14] = (density >>> 8) & 0xff;
    out[15] = density & 0xff;
    out[16] = (density >>> 8) & 0xff;
    out[17] = density & 0xff;
  }
  return out;
}

export function extensionForFormat(format: ExportFormat | string): string {
  if (format === "image/jpeg") return "jpg";
  if (format === "image/webp") return "webp";
  return "png";
}

export function stripFileExtension(filename: string): string {
  const trimmed = filename.trim();
  const lastDot = trimmed.lastIndexOf(".");
  if (lastDot <= 0) return trimmed || "image";
  return trimmed.slice(0, lastDot);
}

export function resolveExportFilename(
  config: Pick<ExportStepConfig, "filenameTemplate" | "format">,
  context: {
    sourceFilename: string;
    pipelineName?: string;
    width?: number;
    height?: number;
  },
): string {
  const ext = extensionForFormat(config.format);
  const baseName = stripFileExtension(context.sourceFilename);
  const pipeline = (context.pipelineName ?? "pixelpipes").trim() || "pixelpipes";
  const template = config.filenameTemplate.trim() || "{file-name}";

  let rendered = template
    .replaceAll("{file-name}", baseName)
    .replaceAll("{name}", baseName)
    .replaceAll("{pipeline}", pipeline)
    .replaceAll("{width}", String(context.width ?? ""))
    .replaceAll("{height}", String(context.height ?? ""))
    .replaceAll("{ext}", ext);

  // Sanitize filesystem-unsafe characters while keeping spaces, dashes, dots, underscores.
  rendered = rendered.replace(/[\\/:*?"<>|]+/g, "-").trim();
  if (!rendered) rendered = baseName || "pixelpipes";

  const lower = rendered.toLowerCase();
  const hasMatchingExt =
    (ext === "png" && lower.endsWith(".png")) ||
    (ext === "jpg" && (lower.endsWith(".jpg") || lower.endsWith(".jpeg"))) ||
    (ext === "webp" && lower.endsWith(".webp"));

  if (!hasMatchingExt) {
    // If template explicitly ended in a different image extension, replace it.
    rendered = rendered.replace(/\.(png|jpe?g|webp)$/i, "");
    rendered = `${rendered}.${ext}`;
  }
  return rendered;
}
