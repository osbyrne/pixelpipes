export function createProcessingWorker() {
  return new Worker(new URL("./processor.worker.ts", import.meta.url), {
    type: "module",
  });
}
