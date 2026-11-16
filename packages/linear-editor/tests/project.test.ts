import { describe, expect, test } from "bun:test";
import { createRoot, flush } from "solid-js";
import { createProject } from "@pixel/linear-editor/project";

function withProject(
  run: (project: ReturnType<typeof createProject>) => void,
  saved?: unknown,
) {
  const entries = new Map<string, string>(
    saved ? [["test", JSON.stringify(saved)]] : [],
  );
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  createRoot((dispose) => {
    try {
      run(createProject({ notify: () => {}, storageKey: "test", storage }));
    } finally {
      dispose();
    }
  });
}

describe("project editing actions", () => {
  test("undo and redo restore an adjustment", () =>
    withProject((project) => {
      const original = project.current()!.value;
      project.update(42);
      flush();
      expect(project.current()!.value).toBe(42);
      project.undo();
      flush();
      expect(project.current()!.value).toBe(original);
      project.redo();
      flush();
      expect(project.current()!.value).toBe(42);
    }));

  test("a new slider gesture clears redo and creates one checkpoint", () =>
    withProject((project) => {
      const original = project.current()!.value;
      project.update(42);
      flush();
      project.undo();
      flush();
      expect(project.redoStack()).toHaveLength(1);
      project.checkpoint();
      flush();
      project.update(20, false);
      flush();
      project.update(30, false);
      flush();
      expect(project.redoStack()).toHaveLength(0);
      expect(project.undoStack()).toHaveLength(1);
      project.undo();
      flush();
      expect(project.current()!.value).toBe(original);
    }));

  test("moving a step preserves selection and is reversible", () =>
    withProject((project) => {
      const selected = project.selected();
      const original = project.steps().map((step) => step.id);
      project.move(-1);
      flush();
      expect(project.selected()).toBe(selected);
      expect(project.steps()[1].id).toBe(selected);
      project.undo();
      flush();
      expect(project.steps().map((step) => step.id)).toEqual(original);
    }));

  test("removing all steps leaves a valid source selection", () =>
    withProject((project) => {
      for (let i = 0; i < 4; i++) {
        project.remove();
        flush();
      }
      expect(project.steps()).toHaveLength(0);
      expect(project.selected()).toBe("source");
      expect(project.current()).toBeUndefined();
      project.add("saturation");
      flush();
      expect(project.current()?.type).toBe("saturation");
    }));

  test("a reloaded project selects one of its own steps", () =>
    withProject(
      (project) => {
        expect(project.current()?.id).toBe("saved-exposure");
      },
      {
        name: "Saved",
        steps: [
          {
            id: "saved-exposure",
            type: "exposure",
            name: "Exposure",
            enabled: true,
            value: 1,
          },
          {
            id: "saved-grain",
            type: "grain",
            name: "Film grain",
            enabled: true,
            value: 20,
          },
        ],
      },
    ));
});
