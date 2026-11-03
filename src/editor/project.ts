import { createSignal, createMemo } from "solid-js";
import { Effect } from "effect";
import {
  definitions,
  initialSteps,
  type Step,
  type Operation,
} from "../pipeline";

export function createProject(
  notify: (message: string) => void,
  storage?: Pick<Storage, "getItem" | "setItem">,
) {
  const stored = (() => {
    try {
      return JSON.parse(
        (storage ?? localStorage).getItem("pixelpipes-project") || "null",
      );
    } catch {
      return null;
    }
  })();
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
          (storage ?? localStorage).setItem(
            "pixelpipes-project",
            JSON.stringify({ name: project(), steps: next }),
          ),
        catch: () => new Error("Storage is full"),
      }),
    ).catch(() => notify("Could not save to this browser."));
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
  const update = (value: number, history = true) =>
    commit(
      steps().map((x) => (x.id === selected() ? { ...x, value } : x)),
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
  const remove = () => {
    const next = steps().filter((x) => x.id !== selected());
    commit(next);
    setSelected(next.at(-1)?.id || "source");
  };
  const move = (direction: number) => {
    const next = [...steps()];
    const index = next.findIndex((x) => x.id === selected());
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
