import {
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  type Accessor,
} from "solid-js";
import type { Step } from "@pixel/effects";
import {
  createRenderer,
  type RendererAsset,
  type RenderStage,
} from "@pixel/image-runtime";

export type PipelineImage = {
  id: string;
  filename: string;
  sourceHash: string;
  error?: boolean;
  url: string;
  width: number;
  height: number;
  previewWidth: number;
  previewHeight: number;
  stages: RenderStage[];
  busy: boolean;
  histogram?: number[][];
};

const imageFromAsset = (asset: RendererAsset): PipelineImage => ({
  id: asset.id,
  filename: asset.filename,
  sourceHash: asset.sourceHash,
  url: asset.url,
  width: asset.width,
  height: asset.height,
  previewWidth: asset.previewWidth,
  previewHeight: asset.previewHeight,
  stages: [],
  busy: true,
});

export function createImageProcessor(
  steps: Accessor<Step[]>,
  notify: (message: string) => void,
  onLoad: () => void,
  options: { demoImage?: { url: string; filename: string } } = {},
) {
  const [images, setImages] = createSignal<PipelineImage[]>([]);
  const [activeImage, setActiveImage] = createSignal("");
  const active = createMemo(
    () => images().find((image) => image.id === activeImage()) || images()[0],
  );
  const renderer = createRenderer();
  let revision = 0;
  let requestId = 0;
  let disposed = false;
  let timer: ReturnType<typeof setTimeout>;
  let imports = Promise.resolve();

  const render = () => {
    if (disposed) return;
    const nextRevision = ++revision;
    const recipe = steps();
    setImages((list) =>
      list.map((image) => ({ ...image, busy: true, error: false })),
    );
    clearTimeout(timer);
    timer = setTimeout(() => {
      renderer.submit({
        requestId: ++requestId,
        revision: nextRevision,
        targets: images().map((image) => ({
          targetId: image.id,
          assetId: image.id,
          steps: recipe,
        })),
      });
    }, 60);
  };

  renderer.subscribe((result) => {
    if (disposed) return;
    setImages((list) =>
      list.map((image) =>
        image.id === result.targetId
          ? {
              ...image,
              stages: result.status === "success" ? result.stages : [],
              histogram:
                result.status === "success" ? result.histogram : undefined,
              busy: result.status === "pending",
              error: result.status === "error",
            }
          : image,
      ),
    );
    if (result.status === "error")
      notify(
        "Could not render this image. Try removing it and importing it again.",
      );
  });

  const importAsset = async (load: () => Promise<RendererAsset>) => {
    try {
      const asset = await load();
      if (disposed) {
        renderer.removeAsset(asset.id);
        return;
      }
      setImages((list) => [...list, imageFromAsset(asset)]);
      setActiveImage(asset.id);
      onLoad();
      render();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not open image.";
      notify(message);
    }
  };

  const importFiles = (files: FileList | File[] | null) => {
    const batch = Array.from(files || []);
    imports = imports.then(async () => {
      for (const file of batch) {
        if (disposed) return;
        await importAsset(() => renderer.importFile(file));
      }
    });
    return imports;
  };

  const removeImage = (id: string) => {
    renderer.removeAsset(id);
    const remaining = images().filter((image) => image.id !== id);
    setImages(remaining);
    if (activeImage() === id) setActiveImage(remaining[0]?.id || "");
  };

  onSettled(() => {
    if (options.demoImage)
      void importAsset(() =>
        renderer.importUrl(options.demoImage!.url, options.demoImage!.filename),
      );
    return () => {
      disposed = true;
      clearTimeout(timer);
      renderer.dispose();
    };
  });

  createEffect(
    () => steps(),
    () => {
      if (images().length) render();
    },
  );

  return {
    images,
    active,
    activeImage,
    setActiveImage,
    removeImage,
    importFiles,
    filename: () => active()?.filename || "No image",
    dimensions: () => ({
      width: active()?.width || 0,
      height: active()?.height || 0,
    }),
    imageUrl: () => active()?.url || "",
    preview: () => active()?.stages.at(-1)?.url || "",
    histogram: () => active()?.histogram || [],
    busy: () => images().some((image) => image.busy),
    importFile: (file?: File) => importFiles(file ? [file] : []),
  };
}
