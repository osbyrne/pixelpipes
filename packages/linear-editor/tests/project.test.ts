import { describe, expect, test } from "bun:test";
import { createRoot, flush } from "solid-js";
import { createProject } from "@pixel/linear-editor/project";

function withProject(run: (project: ReturnType<typeof createProject>) => void) {
  const entries = new Map<string, string>();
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

  test("migrates a valid legacy recipe only when the new key is absent", () => {
    const entries = new Map<string, string>();
    entries.set(
      "pixelpipes-project",
      JSON.stringify({ name: "Old recipe", steps: [] }),
    );
    createRoot((dispose) => {
      try {
        const project = createProject({
          notify: () => {},
          storageKey: "pixelpipes-project-v1",
          legacyStorageKey: "pixelpipes-project",
          storage: {
            getItem: (key) => entries.get(key) ?? null,
            setItem: (key, value) => void entries.set(key, value),
          },
        });
        expect(project.project()).toBe("Old recipe");
        expect(project.steps()).toEqual([]);
        expect(entries.get("pixelpipes-project-v1")).toBe(
          entries.get("pixelpipes-project"),
        );
        expect(entries.has("pixelpipes-project")).toBe(true);
      } finally {
        dispose();
      }
    });
  });

  test("does not replace malformed current data from a legacy key", () => {
    const entries = new Map<string, string>([
      ["pixelpipes-project-v1", "not-json"],
      [
        "pixelpipes-project",
        JSON.stringify({ name: "Old recipe", steps: [] }),
      ],
    ]);
    createRoot((dispose) => {
      try {
        const project = createProject({
          notify: () => {},
          storageKey: "pixelpipes-project-v1",
          legacyStorageKey: "pixelpipes-project",
          storage: {
            getItem: (key) => entries.get(key) ?? null,
            setItem: (key, value) => void entries.set(key, value),
          },
        });
        expect(project.project()).toBe("Dune study");
        expect(entries.get("pixelpipes-project-v1")).toBe("not-json");
        expect(entries.get("pixelpipes-project")).toContain("Old recipe");
      } finally {
        dispose();
      }
    });
  });
});
