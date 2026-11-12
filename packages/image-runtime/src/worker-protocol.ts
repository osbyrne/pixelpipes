import type { Step } from "@pixel/effects";

export type WorkerRequest =
  | { remove: string }
  | {
      id: number;
      pixels: Uint8ClampedArray;
      width: number;
      height: number;
      steps: readonly Step[];
      imageId?: string;
      sourceHash?: string;
      known?: readonly string[];
      targetId?: string;
      requestId?: number;
      revision?: number;
    };

export type WorkerResponse = {
  id: number;
  imageId?: string;
  targetId?: string;
  requestId?: number;
  revision?: number;
  pixels?: Uint8ClampedArray;
  width?: number;
  height?: number;
  stages?: { key: string; hash: string; blob?: Blob }[];
  histogram?: number[][];
  error?: boolean;
};
