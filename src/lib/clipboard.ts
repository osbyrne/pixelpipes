type ClipboardDataLike = {
  items?: ArrayLike<{
    kind: string;
    type: string;
    getAsFile(): File | null;
  }>;
  files?: ArrayLike<File>;
};

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "url",
  "tel",
  "email",
  "password",
  "number",
]);

export function isTextEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") {
    const type = ((target as HTMLInputElement).type || "text").toLowerCase();
    return TEXT_INPUT_TYPES.has(type);
  }
  return false;
}

function extensionForMime(mime: string): string {
  const lower = mime.toLowerCase();
  if (lower === "image/jpeg" || lower === "image/jpg") return "jpg";
  if (lower === "image/webp") return "webp";
  if (lower === "image/gif") return "gif";
  if (lower === "image/avif") return "avif";
  if (lower === "image/svg+xml") return "svg";
  if (lower === "image/bmp") return "bmp";
  return "png";
}

function makeUniqueFilename(
  rawName: string,
  mimeType: string,
  usedNames: Set<string>,
): string {
  const trimmed = rawName.trim();
  const ext = extensionForMime(mimeType);
  const candidate = trimmed || `pasted-image.${ext}`;
  if (!usedNames.has(candidate.toLowerCase())) {
    usedNames.add(candidate.toLowerCase());
    return candidate;
  }

  const dot = candidate.lastIndexOf(".");
  const stem = dot > 0 ? candidate.slice(0, dot) : candidate;
  const suffix = dot > 0 ? candidate.slice(dot) : `.${ext}`;

  let index = 2;
  while (usedNames.has(`${stem}-${index}${suffix}`.toLowerCase())) {
    index++;
  }
  const unique = `${stem}-${index}${suffix}`;
  usedNames.add(unique.toLowerCase());
  return unique;
}

/**
 * Extracts image files from a ClipboardEvent's `clipboardData`, preserving
 * meaningful names and disambiguating duplicate/unnamed pasted screenshots.
 */
export function extractPastedImageFiles(
  clipboardData: ClipboardDataLike | null | undefined,
  existingNames: Iterable<string> = [],
): File[] {
  if (!clipboardData) return [];
  const rawFiles: File[] = [];

  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file && (file.type.startsWith("image/") || item.type.startsWith("image/"))) {
        rawFiles.push(file);
      }
    }
  }

  if (rawFiles.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const file = clipboardData.files[i];
      if (file && file.type.startsWith("image/")) {
        rawFiles.push(file);
      }
    }
  }

  const usedNames = new Set<string>();
  for (const name of existingNames) {
    usedNames.add(name.toLowerCase());
  }

  return rawFiles.map((file) => {
    const mime = file.type || "image/png";
    const uniqueName = makeUniqueFilename(file.name, mime, usedNames);
    if (uniqueName === file.name && file.type === mime) {
      return file;
    }
    return new File([file], uniqueName, {
      type: mime,
      lastModified: file.lastModified || Date.now(),
    });
  });
}
