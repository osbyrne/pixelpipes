import { createSignal, onSettled } from "solid-js";
import type { Operation } from "@pixel/effects";
import { createBackend } from "@pixel/linear-editor/backend";
import { exportImageBlob } from "@pixel/image-runtime";

export function createEditor() {
  const [modal, setModal] = createSignal<
    "add" | "export" | "help" | "project" | null
  >(null);
  const [query, setQuery] = createSignal("");
  const [toast, setToast] = createSignal("");
  const [exportFormat, setExportFormat] = createSignal("image/png");
  const [exporting, setExporting] = createSignal(false);
  let toastTimer: ReturnType<typeof setTimeout>;
  const notify = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(""), 3500);
  };
  const backend = createBackend(notify, () => {}, {
    storageKey: "pixelpipes-project-v1",
    legacyStorageKey: "pixelpipes-project",
    demoImage: { url: "/dunes.jpg", filename: "desert-dunes.jpg" },
  });
  const projectState = backend;
  const image = backend;
  let fileInput: HTMLInputElement | undefined;
  const bindFileInput = (element: HTMLInputElement) => {
    fileInput = element;
  };
  const openImport = () => fileInput?.click();
  const add = (type: Operation) => {
    projectState.add(type);
    setModal(null);
  };
  onSettled(() => {
    const keyboard = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      if (e.key === "Escape") setModal(null);
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        e.shiftKey ? projectState.redo() : projectState.undo();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "o") {
        e.preventDefault();
        openImport();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setQuery("");
        setModal("add");
      }
    };
    window.addEventListener("keydown", keyboard);
    return () => {
      clearTimeout(toastTimer);
      window.removeEventListener("keydown", keyboard);
    };
  });
  const exportImage = async () => {
    if (!image.imageUrl()) {
      notify("Import an image to export.");
      return;
    }
    setExporting(true);
    try {
      const blob = await exportImageBlob(
        image.imageUrl(),
        projectState.steps(),
        exportFormat(),
      );
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${projectState
        .project()
        .replace(/[^a-z0-9-]/gi, "-")
        .toLowerCase()}.${exportFormat() === "image/png" ? "png" : "jpg"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setModal(null);
      notify("Your image has been exported.");
    } catch {
      notify("Export failed. Try a smaller image.");
    } finally {
      setExporting(false);
    }
  };
  return {
    ...backend,
    backend,
    modal,
    setModal,
    query,
    setQuery,
    toast,
    notify,
    exportFormat,
    setExportFormat,
    exporting,
    bindFileInput,
    openImport,
    add,
    exportImage,
  };
}

export type Editor = ReturnType<typeof createEditor>;
