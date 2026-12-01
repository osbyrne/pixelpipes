import { PNG } from "pngjs";
import type { Download, Page } from "@playwright/test";

export function transparentPngFixture() {
  const png = new PNG({ width: 2, height: 1 });
  png.data.set([220, 40, 80, 0, 40, 180, 220, 127]);
  return PNG.sync.write(png);
}

export function samplePngFixture(width = 64, height = 48) {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      png.data[i] = Math.round((x / Math.max(1, width - 1)) * 200 + 30);
      png.data[i + 1] = Math.round((y / Math.max(1, height - 1)) * 180 + 40);
      png.data[i + 2] = 140;
      png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

export async function downloadPng(page: Page, trigger: () => Promise<void>) {
  const downloadPromise = page.waitForEvent("download");
  await trigger();
  const download: Download = await downloadPromise;
  const failure = await download.failure();
  if (failure) throw new Error(`Image export failed: ${failure}`);
  const stream = await download.createReadStream();
  if (!stream) throw new Error("Image export did not produce a readable file");
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return PNG.sync.read(Buffer.concat(chunks));
}

export async function dispatchFileDrag(
  page: Page,
  selector: string,
  type: "dragenter" | "drop",
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  await page.locator(selector).evaluate(
    (element, payload) => {
      const binary = atob(payload.base64);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], payload.name, { type: payload.mimeType }));
      element.dispatchEvent(
        new DragEvent(payload.type, { bubbles: true, cancelable: true, dataTransfer: transfer }),
      );
    },
    {
      type,
      name: file.name,
      mimeType: file.mimeType,
      base64: file.buffer.toString("base64"),
    },
  );
}
