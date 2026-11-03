import { createSignal, createEffect, onSettled, type Accessor } from "solid-js";
import { histogramPaths, type Step } from "../pipeline";

export function createImageProcessor(
  steps: Accessor<Step[]>,
  notify: (message: string) => void,
  onLoad: () => void,
) {
  const [filename, setFilename] = createSignal("desert-dunes.jpg");
  const [dimensions, setDimensions] = createSignal({
    width: 1920,
    height: 1280,
  });
  const [imageUrl, setImageUrl] = createSignal("/dunes.jpg");
  const [source, setSource] = createSignal<ImageData>();
  const [preview, setPreview] = createSignal("");
  const [histogram, setHistogram] = createSignal<string[]>([]);
  const [busy, setBusy] = createSignal(false);
  let worker: Worker;
  let requestId = 0;
  let timer: ReturnType<typeof setTimeout>;
  const loadImage = (url: string) => {
    const img = new Image();
    img.onload = () => {
      setDimensions({ width: img.naturalWidth, height: img.naturalHeight });
      const scale = Math.min(
        1,
        1600 / img.naturalWidth,
        1600 / img.naturalHeight,
      );
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale);
      c.height = Math.round(img.naturalHeight * scale);
      const ctx = c.getContext("2d")!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      setSource(ctx.getImageData(0, 0, c.width, c.height));
      setImageUrl(url);
      onLoad();
    };
    img.onerror = () =>
      notify("This image could not be opened. Try a PNG, JPEG or WebP.");
    img.src = url;
  };
  const importFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      notify("Choose a PNG, JPEG, WebP or another supported image.");
      return;
    }
    setFilename(file.name);
    loadImage(URL.createObjectURL(file));
    notify("Image imported. Your pipeline is ready.");
  };
  onSettled(() => {
    worker = new Worker(new URL("../processor.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }) => {
      if (data.id !== requestId) return;
      const c = document.createElement("canvas");
      c.width = data.width;
      c.height = data.height;
      c.getContext("2d")!.putImageData(
        new ImageData(data.pixels, data.width, data.height),
        0,
        0,
      );
      setPreview(c.toDataURL("image/jpeg", 0.95));
      setHistogram(histogramPaths(data.pixels));
      setBusy(false);
    };
    worker.onerror = () => {
      setBusy(false);
      notify("Image processing failed. Please reload and try again.");
    };
    loadImage("/dunes.jpg");
    return () => {
      worker.terminate();
      clearTimeout(timer);
    };
  });
  createEffect(
    () => ({ image: source(), steps: steps() }),
    ({ image, steps }) => {
      if (!image || !worker) return;
      setBusy(true);
      const id = ++requestId;
      clearTimeout(timer);
      timer = setTimeout(
        () =>
          worker.postMessage({
            id,
            pixels: image.data,
            width: image.width,
            height: image.height,
            steps,
          }),
        30,
      );
    },
  );
  return {
    filename,
    dimensions,
    imageUrl,
    preview,
    histogram,
    busy,
    importFile,
  };
}
