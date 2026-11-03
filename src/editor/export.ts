import { Effect } from "effect";
import type { Step } from "../pipeline";

export function exportImageBlob(
  imageUrl: string,
  steps: Step[],
  format: string,
) {
  return Effect.runPromise(
    Effect.tryPromise({
      try: async () => {
        const img = new Image();
        img.src = imageUrl;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = await new Promise<ImageData>((resolve, reject) => {
          const exportWorker = new Worker(
            new URL("../processor.worker.ts", import.meta.url),
            { type: "module" },
          );
          exportWorker.onmessage = ({ data }) => {
            exportWorker.terminate();
            resolve(new ImageData(data.pixels, data.width, data.height));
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
        ctx.putImageData(result, 0, 0);
        return await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("Export failed"))),
            format,
            0.95,
          ),
        );
      },
      catch: () => new Error("Could not export image"),
    }),
  );
}
