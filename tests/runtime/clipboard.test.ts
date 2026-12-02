import { describe, expect, test } from "bun:test";
import { extractPastedImageFiles } from "../../src/lib/clipboard";

describe("clipboard image extraction", () => {
  test("extracts image files from clipboard items and ignores non-image items", () => {
    const png = new File([new Uint8Array([1, 2, 3])], "screenshot.png", {
      type: "image/png",
    });
    const txt = new File(["hello"], "note.txt", { type: "text/plain" });

    const files = extractPastedImageFiles({
      items: [
        { kind: "string", type: "text/plain", getAsFile: () => null },
        { kind: "file", type: "text/plain", getAsFile: () => txt },
        { kind: "file", type: "image/png", getAsFile: () => png },
      ],
    });

    expect(files).toHaveLength(1);
    expect(files[0].name).toBe("screenshot.png");
    expect(files[0].type).toBe("image/png");
  });

  test("falls back to clipboardData.files and disambiguates duplicate or unnamed screenshots", () => {
    const unnamed = new File([new Uint8Array([1])], "", { type: "image/jpeg" });
    const dup1 = new File([new Uint8Array([2])], "image.png", { type: "image/png" });
    const dup2 = new File([new Uint8Array([3])], "image.png", { type: "image/png" });

    const files = extractPastedImageFiles(
      { files: [unnamed, dup1, dup2] },
      ["image.png"],
    );

    expect(files.map((f) => f.name)).toEqual([
      "pasted-image.jpg",
      "image-2.png",
      "image-3.png",
    ]);
    expect(files.map((f) => f.type)).toEqual([
      "image/jpeg",
      "image/png",
      "image/png",
    ]);
  });
});
