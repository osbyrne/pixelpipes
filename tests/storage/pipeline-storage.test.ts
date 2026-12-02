import { describe, expect, test } from "bun:test";
import { ROOT_NODE_ID, type RecipeDocument } from "../../src/model/recipe-tree";
import {
  ACTIVE_PIPELINE_STORAGE_KEY,
  SAVED_PIPELINES_STORAGE_KEY,
  deleteSavedPipelineFromStorage,
  loadActivePipeline,
  loadSavedPipelines,
  loadSessionState,
  parsePipelineJson,
  saveActivePipeline,
  savePipelineToStorage,
  saveSessionState,
  serializePipelineJson,
} from "../../src/storage";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

const sampleDoc: RecipeDocument = {
  version: 2,
  name: "Warm film",
  nodes: [
    {
      id: "node-exp",
      parentId: ROOT_NODE_ID,
      step: {
        id: "step-exp",
        type: "exposure",
        name: "Exposure",
        enabled: true,
        value: 0.5,
      },
    },
    {
      id: "node-temp",
      parentId: "node-exp",
      step: {
        id: "step-temp",
        type: "temperature",
        name: "Temperature",
        enabled: true,
        value: 20,
      },
    },
    {
      id: "node-grain",
      parentId: "node-exp",
      step: {
        id: "step-grain",
        type: "grain",
        name: "Film grain",
        enabled: true,
        value: 15,
      },
    },
  ],
};

describe("Pipeline JSON browser storage", () => {
  test("serializes and parses v2, wrapped SavedPipeline, and legacy v1 JSON", () => {
    const json = serializePipelineJson(sampleDoc);
    expect(parsePipelineJson(json)).toEqual(sampleDoc);

    const wrapped = JSON.stringify({
      id: "saved-1",
      name: "Warm film",
      savedAt: "2026-12-02T16:00:00.000Z",
      document: sampleDoc,
    });
    expect(parsePipelineJson(wrapped)).toEqual(sampleDoc);

    const legacy = JSON.stringify({
      name: "Legacy look",
      steps: [
        { id: "a", type: "exposure", name: "Exposure", enabled: true, value: 0.4 },
      ],
    });
    const migrated = parsePipelineJson(legacy);
    expect(migrated?.version).toBe(2);
    expect(migrated?.name).toBe("Legacy look");
    expect(migrated?.nodes).toHaveLength(1);

    expect(parsePipelineJson("not-json")).toBeNull();
    expect(parsePipelineJson(JSON.stringify({ version: 2, name: "Bad", nodes: [{ id: "root", parentId: "root", step: {} }] }))).toBeNull();
  });

  test("saves, updates by name, loads, and deletes JSON pipelines in browser storage", () => {
    const storage = createMemoryStorage();

    const first = savePipelineToStorage("Warm Film", sampleDoc, {
      storage,
      id: "pipe-1",
      now: new Date("2026-12-02T10:00:00.000Z"),
    });
    expect(first.saved).toBe(true);
    expect(first.list).toHaveLength(1);

    const rawStored = storage.getItem(SAVED_PIPELINES_STORAGE_KEY);
    expect(rawStored).not.toBeNull();
    expect(JSON.parse(rawStored!)[0].document.nodes).toHaveLength(3);

    const secondDoc: RecipeDocument = {
      version: 2,
      name: "Crisp",
      nodes: [sampleDoc.nodes[0]],
    };
    const second = savePipelineToStorage("Crisp", secondDoc, {
      storage,
      id: "pipe-2",
      now: new Date("2026-12-02T11:00:00.000Z"),
    });
    expect(second.list.map((p) => p.name)).toEqual(["Crisp", "Warm Film"]);

    // Saving with matching name (case-insensitive) updates existing entry in place and bumps recency.
    const updated = savePipelineToStorage("warm film", secondDoc, {
      storage,
      now: new Date("2026-12-02T12:00:00.000Z"),
    });
    expect(updated.list).toHaveLength(2);
    expect(updated.entry.id).toBe("pipe-1");
    expect(updated.list[0].name).toBe("warm film");
    expect(updated.list[0].document.nodes).toHaveLength(1);

    expect(loadSavedPipelines(storage).map((p) => p.id)).toEqual([
      "pipe-1",
      "pipe-2",
    ]);

    const afterDelete = deleteSavedPipelineFromStorage("pipe-2", storage);
    expect(afterDelete.saved).toBe(true);
    expect(afterDelete.list.map((p) => p.id)).toEqual(["pipe-1"]);
  });

  test("persists active pipeline and session state cleanly", () => {
    const storage = createMemoryStorage();
    expect(saveActivePipeline(sampleDoc, storage)).toBe(true);
    expect(storage.getItem(ACTIVE_PIPELINE_STORAGE_KEY)).not.toBeNull();
    expect(loadActivePipeline(storage)).toEqual(sampleDoc);

    const session = {
      activeImageId: "img-1",
      selectedNodeId: "node-temp",
      hasImages: true,
      imageIds: ["img-1", "img-2"],
    };
    expect(saveSessionState(session, storage)).toBe(true);
    expect(loadSessionState(storage)).toEqual(session);
  });
});
