import {
  emptyRecipeDocument,
  migrateLegacyLinearProject,
  validateRecipeDocument,
  type RecipeDocument,
} from "../model/recipe-tree";

export const ACTIVE_PIPELINE_STORAGE_KEY = "pixelpipes-project-v2";
export const LEGACY_PIPELINE_STORAGE_KEY = "pixelpipes-project-v1";
export const SAVED_PIPELINES_STORAGE_KEY = "pixelpipes-saved-pipelines-v1";
export const SESSION_STATE_STORAGE_KEY = "pixelpipes-session-v1";

export type SavedPipeline = {
  id: string;
  name: string;
  savedAt: string;
  document: RecipeDocument;
};

export type EditorSessionState = {
  activeImageId: string;
  selectedNodeId: string | null;
  hasImages: boolean;
  imageIds?: string[];
};

function defaultStorage(): Storage | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage;
}

export function serializePipelineJson(document: RecipeDocument): string {
  return JSON.stringify(document, null, 2);
}

/**
 * Parses a pipeline JSON string into a validated v2 RecipeDocument.
 * Accepts a direct v2 RecipeDocument, a SavedPipeline wrapper (`{ document }`),
 * or a legacy v1 linear project (`{ name, steps }`).
 */
export function parsePipelineJson(raw: string): RecipeDocument | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const direct = validateRecipeDocument(parsed);
  if (direct) return direct;
  if (parsed && typeof parsed === "object" && "document" in parsed) {
    const wrapped = validateRecipeDocument(
      (parsed as { document?: unknown }).document,
    );
    if (wrapped) return wrapped;
  }
  return migrateLegacyLinearProject(parsed);
}

function validateSavedPipeline(value: unknown): SavedPipeline | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<SavedPipeline>;
  if (
    typeof candidate.id !== "string" ||
    candidate.id.length === 0 ||
    typeof candidate.name !== "string" ||
    candidate.name.trim().length === 0 ||
    typeof candidate.savedAt !== "string"
  ) {
    return null;
  }
  const doc = validateRecipeDocument(candidate.document);
  if (!doc) return null;
  return {
    id: candidate.id,
    name: candidate.name.trim(),
    savedAt: candidate.savedAt,
    document: { ...doc, name: candidate.name.trim() },
  };
}

export function loadActivePipeline(
  storage: Storage | null = defaultStorage(),
): RecipeDocument {
  if (!storage) return emptyRecipeDocument();
  try {
    const rawV2 = storage.getItem(ACTIVE_PIPELINE_STORAGE_KEY);
    if (rawV2) {
      const parsed = validateRecipeDocument(JSON.parse(rawV2));
      if (parsed) return parsed;
    }
    const rawV1 = storage.getItem(LEGACY_PIPELINE_STORAGE_KEY);
    if (rawV1) {
      const migrated = migrateLegacyLinearProject(JSON.parse(rawV1));
      if (migrated) return migrated;
    }
  } catch {
    // Fall back to empty recipe on corrupt storage.
  }
  return emptyRecipeDocument();
}

export function saveActivePipeline(
  document: RecipeDocument,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(ACTIVE_PIPELINE_STORAGE_KEY, JSON.stringify(document));
    return true;
  } catch {
    return false;
  }
}

export function loadSavedPipelines(
  storage: Storage | null = defaultStorage(),
): SavedPipeline[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_PIPELINES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: SavedPipeline[] = [];
    for (const item of parsed) {
      const entry = validateSavedPipeline(item);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      valid.push(entry);
    }
    return valid.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

function writeSavedPipelines(
  entries: SavedPipeline[],
  storage: Storage | null,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVED_PIPELINES_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

export function savePipelineToStorage(
  name: string,
  document: RecipeDocument,
  options: {
    storage?: Storage | null;
    id?: string;
    now?: Date;
  } = {},
): { entry: SavedPipeline; list: SavedPipeline[]; saved: boolean } {
  const storage = options.storage !== undefined ? options.storage : defaultStorage();
  const trimmed = name.trim() || document.name.trim() || "Untitled pipeline";
  const savedAt = (options.now ?? new Date()).toISOString();
  const normalizedDoc: RecipeDocument = {
    ...structuredClone(document),
    name: trimmed,
  };
  const existing = loadSavedPipelines(storage);
  const matchIndex = existing.findIndex(
    (item) =>
      (options.id && item.id === options.id) ||
      item.name.toLowerCase() === trimmed.toLowerCase(),
  );
  const entry: SavedPipeline = {
    id:
      matchIndex >= 0
        ? existing[matchIndex].id
        : (options.id ?? crypto.randomUUID()),
    name: trimmed,
    savedAt,
    document: normalizedDoc,
  };
  const next =
    matchIndex >= 0
      ? [entry, ...existing.filter((_, index) => index !== matchIndex)]
      : [entry, ...existing];
  const saved = writeSavedPipelines(next, storage);
  return { entry, list: next, saved };
}

export function deleteSavedPipelineFromStorage(
  id: string,
  storage: Storage | null = defaultStorage(),
): { list: SavedPipeline[]; saved: boolean } {
  const existing = loadSavedPipelines(storage);
  const next = existing.filter((entry) => entry.id !== id);
  const saved = writeSavedPipelines(next, storage);
  return { list: next, saved };
}

export function loadSessionState(
  storage: Storage | null = defaultStorage(),
): EditorSessionState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SESSION_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<EditorSessionState>;
    if (!parsed || typeof parsed !== "object") return null;
    const imageIds = Array.isArray(parsed.imageIds)
      ? parsed.imageIds.filter((id): id is string => typeof id === "string" && id.length > 0)
      : undefined;
    return {
      activeImageId:
        typeof parsed.activeImageId === "string" ? parsed.activeImageId : "",
      selectedNodeId:
        typeof parsed.selectedNodeId === "string"
          ? parsed.selectedNodeId
          : null,
      hasImages:
        imageIds !== undefined ? imageIds.length > 0 : parsed.hasImages === true,
      ...(imageIds !== undefined && { imageIds }),
    };
  } catch {
    return null;
  }
}

export function saveSessionState(
  state: EditorSessionState,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SESSION_STATE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
