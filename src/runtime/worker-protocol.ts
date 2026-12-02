import type { Step } from "../effects";

export type WorkerRequest =
  | { remove: string }
  | {
      id: number;
      pixels: Uint8ClampedArray;
      width: number;
      height: number;
      sourceWidth?: number;
      sourceHeight?: number;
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
  resolutionDpi?: number;
  stages?: {
    key: string;
    hash: string;
    blob?: Blob;
    width?: number;
    height?: number;
    logicalWidth?: number;
    logicalHeight?: number;
    resolutionDpi?: number;
  }[];
  histogram?: number[][];
  error?: boolean;
};
