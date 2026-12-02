import { expect, test, type Page } from "@playwright/test";
import {
  dispatchFileDrag,
  downloadPng,
  samplePngFixture,
  transparentPngFixture,
} from "./helpers";

async function addFiles(page: Page, names: string[]) {
  const buffer = samplePngFixture();
  await page.locator('input[type="file"]').setInputFiles(
    names.map((name) => ({ name, mimeType: "image/png", buffer })),
  );
}

const EFFECT_CATEGORY: Record<string, string> = {
  "Color to alpha": "Color",
  Exposure: "Tone",
  Contrast: "Tone",
  Temperature: "Color",
  Saturation: "Color",
  "Film grain": "Distort & Noise",
  "Gaussian blur": "Blur",
  "Sobel edge": "Edge Detect",
};

async function pickEffectFromPopover(page: Page, effectName: string) {
  const category = EFFECT_CATEGORY[effectName];
  if (!category) throw new Error(`Unknown test effect category for ${effectName}`);
  const trigger = page
    .locator(".effect-picker-popover")
    .first()
    .getByRole("menuitem", { name: new RegExp(`^${category}`) });
  await trigger.hover();
  const item = page
    .locator(".effect-submenu-content")
    .getByRole("menuitem", { name: new RegExp(`^${effectName}`) });
  await expect(item).toBeVisible();
  await item.click();
}

test("Effect canvas supports pan/zoom, hover + pipe insertion, branching, undo/redo, and export", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  // Follows browser light and dark color schemes automatically.
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(245, 245, 245)");
  await expect(page.locator("body")).toHaveCSS("color", "rgb(20, 20, 20)");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(10, 10, 10)");
  await expect(page.locator("body")).toHaveCSS("color", "rgb(237, 237, 237)");

  // App starts empty with 0 images, 0 effects, and neither Pipes tab nor top-bar Effects dropdown.
  await expect(page.locator(".tree-empty")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Pipes" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Effects" })).toHaveCount(0);

  // Import two images onto the canvas; nothing is selected yet so inspector is hidden.
  await addFiles(page, ["first.png", "second.png"]);
  await expect(page.locator(".tree-node-card.source")).toHaveCount(2);
  await expect(page.locator(".tree-inspector")).toHaveCount(0);

  // Canvas spans full viewport edge-to-edge; selecting a card reveals the left floating inspector,
  // and clicking away on empty canvas deselects it and hides the inspector.
  const pageSize = page.viewportSize()!;
  const canvasBox = (await page.locator(".tree-canvas-viewport").boundingBox())!;
  expect(canvasBox.width).toBe(pageSize.width);
  expect(canvasBox.height).toBe(pageSize.height);

  await page.getByRole("button", { name: "Select source first.png" }).click();
  await expect(page.locator(".tree-inspector")).toBeVisible();
  const inspectorBox = (await page.locator(".tree-inspector").boundingBox())!;
  expect(inspectorBox.x).toBeLessThan(32);

  await page.mouse.click(canvasBox.x + canvasBox.width - 60, canvasBox.y + canvasBox.height - 60);
  await expect(page.locator(".tree-inspector")).toHaveCount(0);

  // Hover source card edge and click + to add Exposure, then Contrast.
  await page.getByRole("button", { name: "Select source first.png" }).hover();
  await page.getByRole("button", { name: "Add effect after first.png on first.png" }).click();
  await pickEffectFromPopover(page, "Exposure");
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(2);

  await page.getByRole("button", { name: "Select Exposure on first.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Exposure on first.png" }).click();
  await pickEffectFromPopover(page, "Contrast");
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(4);
  await expect(page.locator(".tree-node-card img")).toHaveCount(6);

  // Insert Temperature IN BETWEEN Exposure and Contrast via the hover + button on the pipe.
  const pipeBtn = page.getByRole("button", { name: "Insert effect before Contrast on first.png" });
  await pipeBtn.focus();
  await pipeBtn.click();
  await pickEffectFromPopover(page, "Temperature");
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(6);
  await expect(page.locator(".tree-node-card img")).toHaveCount(8);

  // Floating pill sits above each bare image and shows title, description, and applied effects chain.
  const contrastCardArticle = page.locator(".tree-node-card.effect", { hasText: "Contrast" }).first();
  const contrastPill = contrastCardArticle.locator(".tree-node-pill");
  await expect(contrastPill).toContainText("Contrast");
  await expect(contrastPill).toContainText("Expand or soften tonal separation.");
  await expect(contrastPill).toContainText("Exposure → Temperature → Contrast");
  const pillBox = (await contrastPill.boundingBox())!;
  const imgBox = (await contrastCardArticle.locator(".tree-node-inner").boundingBox())!;
  expect(pillBox.y + pillBox.height).toBeLessThanOrEqual(imgBox.y);

  // Spawn a brand-new sibling branch (Saturation) off Exposure via Exposure's hover + handle.
  await page.getByRole("button", { name: "Select Exposure on first.png" }).hover();
  await page.getByRole("button", { name: "Add new branch from Exposure on first.png" }).click();
  await pickEffectFromPopover(page, "Saturation");
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(8);
  await expect(page.locator(".tree-node-card img")).toHaveCount(10);

  // Test zoom, bounded pan (<= 100px past outermost cards), and Excalidraw-style minimap.
  const world = page.locator(".tree-canvas-world");
  await expect(world).toHaveAttribute("data-zoom", "1.00");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(world).toHaveAttribute("data-zoom", "1.15");
  await page.getByRole("button", { name: "115%" }).click();
  await expect(world).toHaveAttribute("data-zoom", "1.00");

  const minimap = page.locator(".canvas-minimap");
  await expect(minimap).toBeVisible();
  await expect(minimap.locator(".minimap-card")).toHaveCount(10);
  await expect(minimap.locator(".minimap-viewport")).toBeVisible();
  const minimapBox = (await minimap.boundingBox())!;
  const controlsBox = (await page.locator(".canvas-controls").boundingBox())!;
  expect(minimapBox.x).toBeLessThan(40);
  expect(minimapBox.y + minimapBox.height).toBeLessThanOrEqual(controlsBox.y);

  // Zoom in so the forest exceeds the viewport horizontally and vertically, then verify pan & 100px bounds.
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(world).toHaveAttribute("data-zoom", "1.30");

  const viewportBox = (await page.locator(".tree-canvas-viewport").boundingBox())!;
  const emptyX = viewportBox.x + viewportBox.width / 2;
  const emptyY = viewportBox.y + 24;
  // Deselect first so we test the strict 100px viewport edge clamp without the left inspector inset.
  await page.mouse.click(emptyX, emptyY);
  await expect(page.locator(".tree-inspector")).toHaveCount(0);

  // Drag far right/down — clamps at 100px past the leftmost/topmost card edges.
  await page.mouse.move(emptyX, emptyY);
  await page.mouse.down();
  await page.mouse.move(emptyX + 500, emptyY + 500);
  await page.mouse.up();
  const maxLeftPan = Number(await world.getAttribute("data-pan-x"));
  const maxTopPan = Number(await world.getAttribute("data-pan-y"));
  // At 1.3x zoom, minX=24 -> -(24 - 100) * 1.3 = 98.8 (rounded 99)
  expect(maxLeftPan).toBeLessThanOrEqual(100);
  expect(maxTopPan).toBeLessThanOrEqual(100);

  // Drag left/up — pans smoothly within bounds.
  await page.mouse.move(emptyX, emptyY);
  await page.mouse.down();
  await page.mouse.move(emptyX - 180, emptyY - 120);
  await page.mouse.up();
  const panAfter = Number(await world.getAttribute("data-pan-x"));
  expect(panAfter).toBeLessThan(maxLeftPan - 50);

  // Clicking on the far right/bottom of the minimap navigates toward the rightmost/bottommost cards.
  await page.mouse.click(minimapBox.x + minimapBox.width - 12, minimapBox.y + minimapBox.height - 12);
  const panAfterMinimap = Number(await world.getAttribute("data-pan-x"));
  expect(panAfterMinimap).toBeLessThan(panAfter);

  await page.getByRole("button", { name: "Fit canvas" }).click();
  await page.getByRole("button", { name: /\d+%/ }).click();

  // Verify sibling branch isolation and ancestor propagation across both images.
  const contrastCard = page.getByRole("button", { name: "Select Contrast on first.png" });
  const satFirstCard = page.getByRole("button", { name: "Select Saturation on first.png" });
  const satSecondCard = page.getByRole("button", { name: "Select Saturation on second.png" });
  const contrastUrlBefore = await contrastCard.locator("img").getAttribute("src");
  const satFirstUrlBefore = await satFirstCard.locator("img").getAttribute("src");
  const satSecondUrlBefore = await satSecondCard.locator("img").getAttribute("src");

  await satFirstCard.click();
  await page.getByRole("slider", { name: "Saturation amount" }).fill("-80");
  await expect.poll(() => satFirstCard.locator("img").getAttribute("src")).not.toBe(satFirstUrlBefore);
  await expect.poll(() => satSecondCard.locator("img").getAttribute("src")).not.toBe(satSecondUrlBefore);
  await expect(contrastCard.locator("img")).toHaveAttribute("src", contrastUrlBefore!);

  await page.getByRole("button", { name: "Select Exposure on first.png" }).click();
  const exposure = page.getByRole("slider", { name: "Exposure amount" });
  await exposure.fill("1");
  await expect.poll(() => contrastCard.locator("img").getAttribute("src")).not.toBe(contrastUrlBefore);

  // Slider keyboard adjustment, undo/redo buttons & shortcuts, and export dialog output diff.
  const beforeEdit = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
  await exposure.focus();
  await exposure.press("ArrowRight");
  await expect(exposure).toHaveValue("1.05");
  await page.getByRole("button", { name: "Undo (⌘Z)" }).click();
  await expect(exposure).toHaveValue("1");
  await page.getByRole("button", { name: "Redo (⌘⇧Z)" }).click();
  await expect(exposure).toHaveValue("1.05");
  await exposure.blur();
  await page.keyboard.press("Control+z");
  await expect(exposure).toHaveValue("1");
  await page.keyboard.press("Control+Shift+Z");
  await expect(exposure).toHaveValue("1.05");

  const edited = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
  expect(edited.data.equals(beforeEdit.data)).toBe(false);

  // Direct export of selected branch from Tree inspector matches source dimensions.
  await satFirstCard.click();
  const treeExport = await downloadPng(page, () =>
    page.getByRole("button", { name: "Export selected" }).click(),
  );
  const sourceDimensions = await page.locator(".tree-node-card.source img").first().evaluate(
    (image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight],
  );
  expect([treeExport.width, treeExport.height]).toEqual(sourceDimensions);

  // Add Color to alpha off source, tune target color + color & alpha thresholds, and export transparent pixels.
  await page.mouse.click(emptyX, emptyY);
  await page.getByRole("button", { name: "Select source first.png" }).hover();
  await page.getByRole("button", { name: "Add new branch from first.png on first.png" }).click();
  await pickEffectFromPopover(page, "Color to alpha");
  await expect(page.getByLabel("Target color")).toHaveValue("#ffffff");
  await page.getByRole("slider", { name: "Color threshold" }).fill("25");
  await page.getByRole("slider", { name: "Alpha threshold" }).fill("75");
  const c2aExport = await downloadPng(page, () =>
    page.getByRole("button", { name: "Export selected" }).click(),
  );
  let hasReducedAlpha = false;
  for (let i = 3; i < c2aExport.data.length; i += 4) {
    if (c2aExport.data[i] < 255) {
      hasReducedAlpha = true;
      break;
    }
  }
  expect(hasReducedAlpha).toBe(true);
  await page.getByRole("button", { name: "Delete branch" }).click();

  // Duplicate variation, delete branch, undo, hover X removal on effect & source nodes.
  await satFirstCard.click();
  await page.getByRole("button", { name: "Duplicate variation" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(10);
  await page.getByRole("button", { name: "Delete branch" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(8);
  await page.getByRole("button", { name: "Undo (⌘Z)" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(10);

  // Hover X button is hidden until hover on both effect and source cards; removing Temperature splices Contrast cleanly.
  const removeTempBtn = page.getByRole("button", { name: "Remove Temperature on first.png" });
  await expect(removeTempBtn).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Select Temperature on first.png" }).hover();
  await expect(removeTempBtn).toHaveCSS("opacity", "1");
  await removeTempBtn.click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(8);
  await expect(page.getByRole("button", { name: "Select Contrast on first.png" })).toBeVisible();

  await page.mouse.move(canvasBox.x + 10, canvasBox.y + 10);
  const removeFirstBtn = page.getByRole("button", { name: "Remove first.png" });
  await expect(removeFirstBtn).toHaveCSS("opacity", "0");
  await page.getByRole("button", { name: "Select source first.png" }).hover();
  await expect(removeFirstBtn).toHaveCSS("opacity", "1");
  await removeFirstBtn.click();

  await page.getByRole("button", { name: "Select source second.png" }).hover();
  await page.getByRole("button", { name: "Remove second.png" }).click();
  await expect(page.locator(".tree-empty")).toBeVisible();

  expect(pageErrors).toEqual([]);
});

test("Accepts dropped images across the workspace and preserves transparent pixels", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  const file = {
    name: "alpha_transparent_very_long_unbroken_filename_example_2026_12_02.png",
    mimeType: "image/png",
    buffer: transparentPngFixture(),
  };
  await dispatchFileDrag(page, ".workspace-shell", "dragenter", file);
  await expect(page.getByText("Add images to your workspace")).toBeVisible();
  await dispatchFileDrag(page, ".workspace-shell", "drop", file);
  await expect(page.getByRole("button", { name: `Select source ${file.name}` })).toBeVisible();

  // Container matches the dropped 2x1 image's exact 2:1 aspect ratio with zero letterboxing.
  const alphaCardBox = (await page.locator(".tree-node-card.source").boundingBox())!;
  const alphaImgBox = (await page.locator(".tree-node-card.source img").boundingBox())!;
  expect(alphaCardBox.width / alphaCardBox.height).toBeCloseTo(2, 1);
  expect(Math.abs(alphaCardBox.width - alphaImgBox.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(alphaCardBox.height - alphaImgBox.height)).toBeLessThanOrEqual(1);

  // Long filenames wrap cleanly inside the source inspector with no horizontal scrollbar.
  await page.getByRole("button", { name: `Select source ${file.name}` }).click();
  const overflowsHorizontally = await page
    .locator(".tree-inspector")
    .evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(overflowsHorizontally).toBe(false);

  await page.getByRole("button", { name: `Select source ${file.name}` }).hover();
  await page.getByRole("button", { name: `Add effect after ${file.name} on ${file.name}` }).click();
  await pickEffectFromPopover(page, "Exposure");
  await expect(page.locator(".tree-node-card.effect img")).toHaveCount(1);

  const exported = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
  expect([exported.width, exported.height]).toEqual([2, 1]);
  expect([exported.data[3], exported.data[7]]).toEqual([0, 127]);
  expect(pageErrors).toEqual([]);
});

test("Liquid Glass surfaces refract in Chromium and respond to Liquid UI settings", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  // Liquid UI is enabled by default and hydrates SVG displacement refraction.
  await expect(page.locator("html")).toHaveAttribute("data-liquid", "on");
  await expect(page.locator('[data-glass="refract"]').first()).toBeVisible();
  await expect(page.locator("svg filter feDisplacementMap").first()).toBeAttached();

  // Import an image so minimap and zoom controls also mount live glass layers.
  await addFiles(page, ["sample.png"]);
  await expect(page.locator(".canvas-minimap [data-glass=\"refract\"]")).toBeAttached();
  await expect(page.locator(".canvas-controls [data-glass=\"refract\"]")).toBeAttached();

  // Open Liquid UI settings, tune optics, toggle solid mode, and reset.
  await page.getByRole("button", { name: "Liquid UI settings" }).click();
  await expect(page.getByRole("dialog", { name: "Liquid UI." })).toBeVisible();

  await page.getByRole("slider", { name: "Blur" }).fill("14");
  await expect(page.locator("html")).toHaveCSS("--glass-blur", "14px");

  await page.getByTestId("liquid-ui-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-liquid", "off");
  await expect(page.locator('[data-glass="solid"]').first()).toBeAttached();

  await page.getByRole("button", { name: "Reset liquid UI" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-liquid", "on");
  await expect(page.locator("html")).toHaveCSS("--glass-blur", "8px");
  await expect(page.locator("html")).toHaveCSS("--glass-opacity", "58%");

  expect(pageErrors).toEqual([]);
});
