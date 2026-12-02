import { describe, expect, test } from "bun:test";
import { PNG } from "pngjs";
import {
  encodePng,
  extractPngChunks,
  resolveExportFilename,
} from "../../src/runtime";

describe("PNG encoder and export filename templates", () => {
  test("encodes lossless PNG at compression level 0 (stored) and level 6 (deflate) with transparency control", async () => {
    const width = 16;
    const height = 16;
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 10;
      rgba[i + 1] = 20;
      rgba[i + 2] = 30;
      rgba[i + 3] = i % 8 === 0 ? 0 : 180;
    }

    const level0 = await encodePng(rgba, width, height, {
      compressionLevel: 0,
      transparency: true,
    });
    const level6 = await encodePng(rgba, width, height, {
      compressionLevel: 6,
      transparency: true,
    });

    // Level 0 uses uncompressed stored blocks, so it is strictly larger than deflated level 6
    expect(level0.byteLength).toBeGreaterThan(level6.byteLength);

    // Both decode identically with pngjs
    const decoded0 = PNG.sync.read(Buffer.from(level0));
    const decoded6 = PNG.sync.read(Buffer.from(level6));
    expect([decoded0.width, decoded0.height]).toEqual([width, height]);
    expect(new Uint8ClampedArray(decoded0.data)).toEqual(rgba);
    expect(new Uint8ClampedArray(decoded6.data)).toEqual(rgba);

    // Disabling PNG transparency flattens alpha onto backgroundColor and encodes colorType 2 (RGB)
    const opaque = await encodePng(rgba, width, height, {
      compressionLevel: 0,
      transparency: false,
      backgroundColor: "#ffffff",
    });
    const ihdr = extractPngChunks(opaque, ["IHDR"])[0];
    expect(ihdr.data[9]).toBe(2); // RGB without alpha
    const decodedOpaque = PNG.sync.read(Buffer.from(opaque));
    // Pixel 0 had alpha=0 -> flattened to pure white
    expect([...decodedOpaque.data.subarray(0, 4)]).toEqual([255, 255, 255, 255]);
  });

  test("writes or strips pHYs resolution, sRGB color profile, tEXt software, and eXIf metadata chunks", async () => {
    const rgba = new Uint8ClampedArray([0, 0, 0, 255]);

    const withMeta = await encodePng(rgba, 1, 1, {
      compressionLevel: 0,
      resolutionDpi: 250,
      metadata: {
        keepResolution: true,
        keepColorProfile: true,
        keepSoftware: true,
        keepExif: false,
      },
    });
    const chunks = extractPngChunks(withMeta, ["pHYs", "sRGB", "tEXt"]);
    expect(chunks.map((c) => c.type)).toEqual(["sRGB", "pHYs", "tEXt"]);

    const phys = chunks.find((c) => c.type === "pHYs")!.data;
    const ppmX =
      ((phys[0] << 24) | (phys[1] << 16) | (phys[2] << 8) | phys[3]) >>> 0;
    expect(ppmX).toBe(Math.round(250 / 0.0254));
    expect(phys[8]).toBe(1); // meters

    const stripped = await encodePng(rgba, 1, 1, {
      compressionLevel: 0,
      resolutionDpi: 250,
      metadata: {
        keepResolution: false,
        keepColorProfile: false,
        keepSoftware: false,
        keepExif: false,
      },
    });
    expect(extractPngChunks(stripped, ["pHYs", "sRGB", "tEXt"])).toEqual([]);
  });

  test("resolves export filename templates cleanly without double extensions", () => {
    expect(
      resolveExportFilename(
        { filenameTemplate: "{file-name} black.png", format: "image/png" },
        { sourceFilename: "shirt-snippet.jpg", pipelineName: "Merch", width: 4000, height: 3000 },
      ),
    ).toBe("shirt-snippet black.png");

    expect(
      resolveExportFilename(
        { filenameTemplate: "{file-name} white", format: "image/png" },
        { sourceFilename: "shirt.png" },
      ),
    ).toBe("shirt white.png");

    expect(
      resolveExportFilename(
        { filenameTemplate: "{name}_{width}x{height}", format: "image/jpeg" },
        { sourceFilename: "logo.png", width: 1200, height: 800 },
      ),
    ).toBe("logo_1200x800.jpg");

    expect(
      resolveExportFilename(
        { filenameTemplate: "{file-name} black.png", format: "image/webp" },
        { sourceFilename: "art.png" },
      ),
    ).toBe("art black.webp");
  });
});
