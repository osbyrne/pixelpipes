import { Effect } from "effect";
import {
  DEFAULT_EXPORT_CONFIG,
  type ExportFormat,
  type ExportStepConfig,
  type Step,
} from "../effects";
import { encodePng, patchJpegResolution } from "./png-encoder";
import { createProcessingWorker } from "./worker";

export type ExportImageResult = {
  blob: Blob;
  width: number;
  height: number;
  resolutionDpi?: number;
};

export type ExportImageOptions = {
  exportConfig?: ExportStepConfig;
  sourceBlob?: Blob;
};

export function exportImageResult(
  imageUrl: string,
  steps: Step[],
  format: string,
  options: ExportImageOptions = {},
): Promise<ExportImageResult> {
  return Effect.runPromise(
    Effect.tryPromise({
      try: async () => {
        const cfg: ExportStepConfig = options.exportConfig ?? {
          ...DEFAULT_EXPORT_CONFIG,
          format:
            format === "image/jpeg" || format === "image/webp"
              ? (format as ExportFormat)
              : "image/png",
          metadata: { ...DEFAULT_EXPORT_CONFIG.metadata },
        };
        const outFormat = cfg.format;

        const img = new Image();
        img.src = imageUrl;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);

        const result = await new Promise<{
          pixels: Uint8ClampedArray;
          width: number;
          height: number;
          resolutionDpi?: number;
        }>((resolve, reject) => {
          const exportWorker = createProcessingWorker();
          exportWorker.onmessage = ({ data }) => {
            exportWorker.terminate();
            if (data.error) reject(new Error("Export failed"));
            else
              resolve({
                pixels: data.pixels,
                width: data.width,
                height: data.height,
                resolutionDpi: data.resolutionDpi,
              });
          };
          exportWorker.onerror = () => {
            exportWorker.terminate();
            reject(new Error("Export failed"));
          };
          exportWorker.postMessage({
            id: 0,
            pixels: pixels.data,
            width: canvas.width,
            height: canvas.height,
            steps,
          });
        });

        if (outFormat === "image/png") {
          let sourcePngBytes: Uint8Array | undefined;
          if (
            options.sourceBlob &&
            (cfg.metadata.keepExif ||
              cfg.metadata.keepColorProfile ||
              cfg.metadata.keepResolution)
          ) {
            sourcePngBytes = new Uint8Array(
              await options.sourceBlob.arrayBuffer(),
            );
          }
          const pngBytes = await encodePng(
            result.pixels,
            result.width,
            result.height,
            {
              compressionLevel: cfg.compressionLevel,
              transparency: cfg.pngTransparency,
              backgroundColor: cfg.backgroundColor,
              resolutionDpi: result.resolutionDpi,
              metadata: cfg.metadata,
              sourcePngBytes,
            },
          );
          return {
            blob: new Blob([pngBytes], { type: "image/png" }),
            width: result.width,
            height: result.height,
            resolutionDpi: result.resolutionDpi,
          };
        }

        // JPEG or WebP export via canvas
        canvas.width = result.width;
        canvas.height = result.height;
        const outCtx = canvas.getContext("2d")!;
        const outputPixels = new Uint8ClampedArray(result.pixels);
        if (outFormat === "image/jpeg") {
          // Flatten transparency onto backgroundColor so JPEG never shows black halos
          const hex = /^#[0-9a-fA-F]{6}$/.test(cfg.backgroundColor)
            ? cfg.backgroundColor
            : "#ffffff";
          const br = parseInt(hex.slice(1, 3), 16);
          const bg = parseInt(hex.slice(3, 5), 16);
          const bb = parseInt(hex.slice(5, 7), 16);
          for (let i = 0; i < outputPixels.length; i += 4) {
            const a = outputPixels[i + 3] / 255;
            outputPixels[i] = Math.round(outputPixels[i] * a + br * (1 - a));
            outputPixels[i + 1] = Math.round(
              outputPixels[i + 1] * a + bg * (1 - a),
            );
            outputPixels[i + 2] = Math.round(
              outputPixels[i + 2] * a + bb * (1 - a),
            );
            outputPixels[i + 3] = 255;
          }
        }
        outCtx.putImageData(
          new ImageData(outputPixels, result.width, result.height),
          0,
          0,
        );
        let blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("Export failed"))),
            outFormat,
            Math.max(0.01, Math.min(1, cfg.quality / 100)),
          ),
        );
        if (
          outFormat === "image/jpeg" &&
          cfg.metadata.keepResolution &&
          result.resolutionDpi
        ) {
          const jpegBytes = patchJpegResolution(
            new Uint8Array(await blob.arrayBuffer()),
            result.resolutionDpi,
          );
          blob = new Blob([jpegBytes], { type: "image/jpeg" });
        }
        return {
          blob,
          width: result.width,
          height: result.height,
          resolutionDpi: result.resolutionDpi,
        };
      },
      catch: () => new Error("Could not export image"),
    }),
  );
}

export function exportImageBlob(
  imageUrl: string,
  steps: Step[],
  format: string,
  options: ExportImageOptions = {},
): Promise<Blob> {
  return exportImageResult(imageUrl, steps, format, options).then(
    (res) => res.blob,
  );
}
