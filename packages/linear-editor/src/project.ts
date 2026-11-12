import { createSignal, createMemo } from "solid-js";
import { Effect } from "effect";
import {
  definitions,
  type Step,
  type Operation,
} from "@pixel/effects";

export const initialSteps: Step[] = [
  "exposure",
  "contrast",
  "temperature",
  "grain",
].map((type, i) => ({
  id: `step-${i}`,
  type: type as Operation,
  name: definitions[type as Operation].name,
  enabled: true,
  value: definitions[type as Operation].initial,
}));

export type ProjectStorage = Pick<Storage, "getItem" | "setItem">;
export type ProjectOptions = {
  notify: (message: string) => void;
  storageKey: string;
  storage?: ProjectStorage;
  legacyStorageKey?: string;
};

type SavedProject = { name: string; steps: Step[] };

export function validateSavedProject(value: unknown): SavedProject | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<SavedProject>;
  if (
    typeof candidate.name !== "string" ||
    !Array.isArray(candidate.steps) ||
    !candidate.steps.every(
      (step) =>
        !!step &&
        typeof step.id === "string" &&
        step.id.length > 0 &&
        typeof step.type === "string" &&
        Object.hasOwn(definitions, step.type) &&
        typeof step.name === "string" &&
        typeof step.enabled === "boolean" &&
        typeof step.value === "number" &&
        Number.isFinite(step.value) &&
        step.value >= definitions[step.type as Operation].min &&
        step.value <= definitions[step.type as Operation].max,
    )
  )
    return null;
  const ids = candidate.steps.map((step) => step.id);
  if (new Set(ids).size !== ids.length) return null;
  return { name: candidate.name, steps: candidate.steps };
}

export function createProject(options: ProjectOptions) {
  const storage =
    options.storage ??
    (typeof localStorage !== "undefined" ? localStorage : undefined);
  const readSaved = (key: string) => {
    try {
      return validateSavedProject(JSON.parse(storage?.getItem(key) || "null"));
    } catch {
      return null;
    }
  };
  const currentValue = (() => {
    try {
      return storage?.getItem(options.storageKey) ?? null;
    } catch {
      return null;
    }
  })();
  let stored = currentValue === null ? null : readSaved(options.storageKey);
  if (currentValue === null && options.legacyStorageKey) {
    stored = readSaved(options.legacyStorageKey);
    if (stored && storage) {
      try {
        storage.setItem(options.storageKey, JSON.stringify(stored));
      } catch {
        options.notify("Could not migrate this browser's saved project.");
      }
    }
  }
  const [steps, setSteps] = createSignal<Step[]>(stored?.steps || initialSteps);
  const [selected, setSelected] = createSignal("step-2");
  const [project, setProject] = createSignal(stored?.name || "Dune study");
  const [undoStack, setUndoStack] = createSignal<Step[][]>([]);
  const [redoStack, setRedoStack] = createSignal<Step[][]>([]);
  const current = createMemo(() => steps().find((x) => x.id === selected()));
  const definition = createMemo(
    () => definitions[current()?.type || "temperature"],
  );
  const persist = (next: Step[]) =>
    Effect.runPromise(
      Effect.try({
        try: () =>
          storage?.setItem(
            options.storageKey,
            JSON.stringify({ name: project(), steps: next }),
          ),
        catch: () => new Error("Storage is full"),
      }),
    ).catch(() => options.notify("Could not save to this browser."));
  const commit = (next: Step[], history = true) => {
    if (history) {
      setUndoStack((h) => [...h.slice(-49), structuredClone(steps())]);
      setRedoStack([]);
    }
    setSteps(next);
    persist(next);
  };
  const undo = () => {
    const stack = undoStack();
    if (!stack.length) return;
    setRedoStack((h) => [...h, steps()]);
    setSteps(stack[stack.length - 1]);
    setUndoStack(stack.slice(0, -1));
    persist(stack[stack.length - 1]);
  };
  const redo = () => {
    const stack = redoStack();
    if (!stack.length) return;
    setUndoStack((h) => [...h, steps()]);
    setSteps(stack[stack.length - 1]);
    setRedoStack(stack.slice(0, -1));
    persist(stack[stack.length - 1]);
  };
  const update = (value: number, history = true, id = selected()) =>
    commit(
      steps().map((x) => (x.id === id ? { ...x, value } : x)),
      history,
    );
  const toggle = (id: string) =>
    commit(
      steps().map((x) => (x.id === id ? { ...x, enabled: !x.enabled } : x)),
    );
  const add = (type: Operation) => {
    const def = definitions[type];
    const id = crypto.randomUUID();
    commit([
      ...steps(),
      { id, type, name: def.name, value: def.initial, enabled: true },
    ]);
    setSelected(id);
  };
  const remove = (id = selected()) => {
    const next = steps().filter((x) => x.id !== id);
    commit(next);
    if (selected() === id) setSelected(next.at(-1)?.id || "source");
  };
  const move = (direction: number, id = selected()) => {
    const next = [...steps()];
    const index = next.findIndex((x) => x.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    commit(next);
  };
  const checkpoint = () => {
    setUndoStack((h) => [...h.slice(-49), structuredClone(steps())]);
    setRedoStack([]);
  };
  return {
    steps,
    selected,
    setSelected,
    project,
    setProject,
    undoStack,
    redoStack,
    current,
    definition,
    persist,
    commit,
    checkpoint,
    undo,
    redo,
    update,
    toggle,
    add,
    remove,
    move,
  };
}
