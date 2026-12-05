import { expect, test, type Page } from "@playwright/test";
import { PNG } from "pngjs";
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
  "Threshold alpha": "Color",
  Threshold: "Color",
  Exposure: "Tone",
  Contrast: "Tone",
  "Brightness-Contrast": "Tone",
  Temperature: "Color",
  Saturation: "Color",
  "Film grain": "Distort & Noise",
  "Gaussian blur": "Blur",
  "Sobel edge": "Edge Detect",
  "Scale image": "Transform",
  "Crop to content": "Transform",
  Export: "Output",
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
    .getByRole("menuitem")
    .filter({
      has: page.locator("strong", { hasText: new RegExp(`^${effectName}$`) }),
    });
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

  // Container matches the dropped 2x1 image's exact 2:1 aspect ratio with zero letterboxing and square corners.
  const alphaCardBox = (await page.locator(".tree-node-card.source").boundingBox())!;
  const alphaImgBox = (await page.locator(".tree-node-card.source img").boundingBox())!;
  expect(alphaCardBox.width / alphaCardBox.height).toBeCloseTo(2, 1);
  expect(Math.abs(alphaCardBox.width - alphaImgBox.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(alphaCardBox.height - alphaImgBox.height)).toBeLessThanOrEqual(1);
  await expect(page.locator(".tree-node-card.source .tree-node-inner")).toHaveCSS("border-radius", "0px");
  const sourceImg = page.locator(".tree-node-card.source img");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(sourceImg).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(sourceImg).toHaveCSS("background-image", /conic-gradient/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(sourceImg).toHaveCSS("background-color", "rgb(26, 26, 26)");
  await expect(sourceImg).toHaveCSS("background-image", /conic-gradient/);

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

test("Persists imported images, edits, and full-res export across hard reloads and new tabs", async ({ page, context }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  // Import two distinct images (standard + transparent alpha) and wait for persistence.
  await page.locator('input[type="file"]').setInputFiles([
    { name: "portrait.png", mimeType: "image/png", buffer: samplePngFixture(48, 64) },
    { name: "alpha.png", mimeType: "image/png", buffer: transparentPngFixture() },
  ]);
  await expect(page.locator(".tree-node-card.source")).toHaveCount(2);

  // Build a branched effect tree and tune parameters.
  await page.getByRole("button", { name: "Select source portrait.png" }).hover();
  await page.getByRole("button", { name: "Add effect after portrait.png on portrait.png" }).click();
  await pickEffectFromPopover(page, "Exposure");
  await page.getByRole("slider", { name: "Exposure amount" }).fill("0.75");

  await page.getByRole("button", { name: "Select Exposure on portrait.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Exposure on portrait.png" }).click();
  await pickEffectFromPopover(page, "Contrast");
  await page.getByRole("slider", { name: "Contrast amount" }).fill("24");
  await expect(page.locator(".tree-node-card.effect img")).toHaveCount(4);

  const exportBeforeReload = await downloadPng(page, () =>
    page.getByRole("button", { name: "Export selected" }).click(),
  );

  // Hard reload (bypassing browser HTTP cache via CDP Page.reload with ignoreCache: true).
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.reload", { ignoreCache: true });

  // Both images, exact aspect dimensions, effect cards, and tuned values are restored.
  await expect(page.locator(".tree-node-card.source")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Select source portrait.png" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select source alpha.png" })).toBeVisible();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(4);
  await expect(page.locator(".tree-node-card.effect img")).toHaveCount(4);

  await page.getByRole("button", { name: "Select Exposure on portrait.png" }).click();
  await expect(page.getByRole("slider", { name: "Exposure amount" })).toHaveValue("0.75");
  await page.getByRole("button", { name: "Select Contrast on portrait.png" }).click();
  await expect(page.getByRole("slider", { name: "Contrast amount" })).toHaveValue("24");

  // Full-resolution export after hard reload matches pixel-for-pixel.
  const exportAfterHardReload = await downloadPng(page, () =>
    page.getByRole("button", { name: "Export selected" }).click(),
  );
  expect([exportAfterHardReload.width, exportAfterHardReload.height]).toEqual([
    exportBeforeReload.width,
    exportBeforeReload.height,
  ]);
  expect(exportAfterHardReload.data.equals(exportBeforeReload.data)).toBe(true);

  // Remove portrait.png, then close the tab and open a brand-new tab (simulating restart).
  await page.getByRole("button", { name: "Select source portrait.png" }).hover();
  await page.getByRole("button", { name: "Remove portrait.png" }).click();
  await expect(page.locator(".tree-node-card.source")).toHaveCount(1);

  await page.close();
  const restartedPage = await context.newPage();
  restartedPage.on("pageerror", (error) => pageErrors.push(error.message));
  await restartedPage.goto("/");

  // Only alpha.png remains, and its transparent pixels survive full-resolution export.
  await expect(restartedPage.locator(".tree-node-card.source")).toHaveCount(1);
  await expect(restartedPage.getByRole("button", { name: "Select source alpha.png" })).toBeVisible();
  await expect(restartedPage.locator(".tree-node-card.effect img")).toHaveCount(2);

  await restartedPage.getByRole("button", { name: "Select Contrast on alpha.png" }).click();
  const alphaExport = await downloadPng(restartedPage, () =>
    restartedPage.getByRole("button", { name: "Export selected" }).click(),
  );
  expect([alphaExport.width, alphaExport.height]).toEqual([2, 1]);
  expect([alphaExport.data[3], alphaExport.data[7]]).toEqual([0, 127]);

  expect(pageErrors).toEqual([]);
});

test("Saves, loads, exports, edits, and deletes pipelines as JSON in browser storage", async ({ page, context }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  await addFiles(page, ["studio.png"]);
  await expect(page.locator(".tree-node-card.source")).toHaveCount(1);

  // Create pipeline #1: Exposure -> Temperature.
  await page.getByRole("button", { name: "Select source studio.png" }).hover();
  await page.getByRole("button", { name: "Add effect after studio.png on studio.png" }).click();
  await pickEffectFromPopover(page, "Exposure");
  await page.getByRole("slider", { name: "Exposure amount" }).fill("0.6");

  await page.getByRole("button", { name: "Select Exposure on studio.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Exposure on studio.png" }).click();
  await pickEffectFromPopover(page, "Temperature");
  await page.getByRole("slider", { name: "Temperature amount" }).fill("30");

  // Save pipeline #1 to browser storage as JSON.
  await page.getByRole("button", { name: "Pipelines" }).click();
  await expect(page.getByRole("dialog", { name: "Pipelines." })).toBeVisible();
  await page.getByLabel("Pipeline name").fill("Warm Look");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('[data-saved-pipeline="Warm Look"]')).toBeVisible();

  // Verify stored payload in localStorage is valid JSON containing the pipeline.
  const storedJson = await page.evaluate(() =>
    localStorage.getItem("pixelpipes-saved-pipelines-v1"),
  );
  expect(storedJson).not.toBeNull();
  const storedList = JSON.parse(storedJson!);
  expect(storedList).toHaveLength(1);
  expect(storedList[0].name).toBe("Warm Look");
  expect(storedList[0].document.nodes).toHaveLength(2);

  // Download pipeline JSON and verify valid RecipeDocument JSON.
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON" }).click();
  const jsonDownload = await downloadPromise;
  expect(jsonDownload.suggestedFilename()).toBe("warm-look-pipeline.json");
  const jsonStream = await jsonDownload.createReadStream();
  const jsonChunks: Buffer[] = [];
  for await (const chunk of jsonStream!) jsonChunks.push(Buffer.from(chunk));
  const exportedJsonText = Buffer.concat(jsonChunks).toString("utf8");
  const exportedDoc = JSON.parse(exportedJsonText);
  expect(exportedDoc.version).toBe(2);
  expect(exportedDoc.name).toBe("Warm Look");
  expect(exportedDoc.nodes).toHaveLength(2);

  await page.getByRole("button", { name: "Close dialog" }).click();

  // Build pipeline #2: delete Exposure branch, add Saturation, and save as "Muted".
  await page.getByRole("button", { name: "Select Exposure on studio.png" }).click();
  await page.getByRole("button", { name: "Delete branch" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(0);

  await page.getByRole("button", { name: "Select source studio.png" }).hover();
  await page.getByRole("button", { name: "Add effect after studio.png on studio.png" }).click();
  await pickEffectFromPopover(page, "Saturation");
  await page.getByRole("slider", { name: "Saturation amount" }).fill("-55");

  await page.getByRole("button", { name: "Pipelines" }).click();
  await page.getByLabel("Pipeline name").fill("Muted");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('[data-saved-pipeline="Muted"]')).toBeVisible();
  await expect(page.locator('[data-saved-pipeline="Warm Look"]')).toBeVisible();

  // Hard reload and verify both saved pipelines AND current workspace survive.
  const cdp = await context.newCDPSession(page);
  await cdp.send("Page.reload", { ignoreCache: true });

  await expect(page.locator(".tree-node-card.source")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Select Saturation on studio.png" })).toBeVisible();

  await page.getByRole("button", { name: "Pipelines" }).click();
  await expect(page.locator('[data-saved-pipeline="Warm Look"]')).toBeVisible();
  await expect(page.locator('[data-saved-pipeline="Muted"]')).toBeVisible();

  // Load "Warm Look" from browser storage onto the current image.
  await page.getByRole("button", { name: "Load pipeline Warm Look" }).click();
  await expect(page.getByRole("button", { name: "Select Exposure on studio.png" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select Temperature on studio.png" })).toBeVisible();
  await expect(page.locator(".tree-node-card.effect img")).toHaveCount(2);

  // Loading a saved pipeline is undoable back to "Muted".
  await page.getByRole("button", { name: "Undo (⌘Z)" }).click();
  await expect(page.getByRole("button", { name: "Select Saturation on studio.png" })).toBeVisible();

  // Test loading via raw JSON editor and deleting a saved pipeline.
  await page.getByRole("button", { name: "Pipelines" }).click();
  await page.getByRole("button", { name: "Edit JSON" }).click();
  const customJson = JSON.stringify({
    version: 2,
    name: "Imported JSON Look",
    nodes: [
      {
        id: "json-node-1",
        parentId: "root",
        step: {
          id: "json-step-1",
          type: "contrast",
          name: "Contrast",
          enabled: true,
          value: 42,
        },
      },
    ],
  });
  await page.getByLabel("Pipeline JSON").fill(customJson);
  await page.getByRole("button", { name: "Load JSON" }).click();
  await expect(page.getByRole("button", { name: "Select Contrast on studio.png" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Contrast amount" })).toHaveValue("42");

  // Delete "Muted" from browser storage and confirm deletion persists across reload.
  await page.getByRole("button", { name: "Pipelines" }).click();
  await page.getByRole("button", { name: "Delete pipeline Muted" }).click();
  await expect(page.locator('[data-saved-pipeline="Muted"]')).toHaveCount(0);
  await expect(page.locator('[data-saved-pipeline="Warm Look"]')).toHaveCount(1);

  await page.reload();
  await page.getByRole("button", { name: "Pipelines" }).click();
  await expect(page.locator('[data-saved-pipeline="Muted"]')).toHaveCount(0);
  await expect(page.locator('[data-saved-pipeline="Warm Look"]')).toHaveCount(1);

  expect(pageErrors).toEqual([]);
});

test("Exposes PWA manifest, icons, service worker offline boot, and install UI", async ({ page, context }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  // Manifest and Apple touch icon links are attached in <head>.
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.webmanifest",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/apple-touch-icon.png",
  );

  // Manifest JSON is valid and all referenced icons resolve with matching PNG dimensions.
  const manifestRes = await page.request.get("/manifest.webmanifest");
  expect(manifestRes.status()).toBe(200);
  const manifest = await manifestRes.json();
  expect(manifest.name).toBe("Pixelpipes");
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/");
  expect(Array.isArray(manifest.icons)).toBe(true);
  expect(manifest.icons.length).toBeGreaterThanOrEqual(4);
  expect(Array.isArray(manifest.file_handlers)).toBe(true);

  for (const icon of manifest.icons as { src: string; sizes: string }[]) {
    const res = await page.request.get(icon.src);
    expect(res.status()).toBe(200);
    const png = PNG.sync.read(await res.body());
    expect(`${png.width}x${png.height}`).toBe(icon.sizes);
  }
  const appleIconRes = await page.request.get("/apple-touch-icon.png");
  expect(appleIconRes.status()).toBe(200);
  const applePng = PNG.sync.read(await appleIconRes.body());
  expect([applePng.width, applePng.height]).toEqual([180, 180]);

  // Service worker registers and becomes active.
  const swScriptUrl = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.active?.scriptURL ?? "";
  });
  expect(swScriptUrl).toMatch(/\/sw\.js$/);

  // Help dialog surfaces install guidance when beforeinstallprompt has not fired.
  await page.getByRole("button", { name: "Help and shortcuts" }).click();
  await expect(page.getByRole("dialog", { name: "Find your flow." })).toBeVisible();
  await page.getByRole("button", { name: "Install", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Install app." })).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();

  // Synthetic beforeinstallprompt reveals the Header Install button and invokes prompt().
  await page.evaluate(() => {
    const w = window as Window & { __installPrompted?: boolean };
    w.__installPrompted = false;
    const evt = Object.assign(new Event("beforeinstallprompt"), {
      platforms: ["web"],
      prompt: async () => {
        w.__installPrompted = true;
      },
      userChoice: Promise.resolve({ outcome: "accepted", platform: "web" }),
    });
    window.dispatchEvent(evt);
  });

  const headerInstall = page.locator("header").getByRole("button", { name: "Install" });
  await expect(headerInstall).toBeVisible();
  await headerInstall.click();

  await expect
    .poll(() =>
      page.evaluate(() => (window as Window & { __installPrompted?: boolean }).__installPrompted),
    )
    .toBe(true);

  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(headerInstall).toHaveCount(0);
  await expect(
    page.locator('[data-slot="toast-title"]', { hasText: "Pixelpipes installed." }),
  ).toBeVisible();

  // Reloading while offline boots cleanly from the service worker precache.
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.locator(".tree-empty")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pipelines" })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }

  expect(pageErrors).toEqual([]);
});

test("Runs full GIMP pipeline with Export step saved in JSON and exports renamed uncompressed PNG with metadata", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  // Create a 20x20 PNG: white margin around a centered 10x10 dark-blue square
  const png = new PNG({ width: 20, height: 20 });
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 20; x++) {
      const i = (y * 20 + x) * 4;
      const inBox = x >= 5 && x < 15 && y >= 5 && y < 15;
      png.data[i] = inBox ? 30 : 255;
      png.data[i + 1] = inBox ? 70 : 255;
      png.data[i + 2] = inBox ? 160 : 255;
      png.data[i + 3] = 255;
    }
  }
  await page.locator('input[type="file"]').setInputFiles([
    { name: "snippet.png", mimeType: "image/png", buffer: PNG.sync.write(png) },
  ]);
  await expect(page.locator(".tree-node-card.source")).toHaveCount(1);

  // 1. Color to alpha (white, 0%, 100%, replace, 100%)
  await page.getByRole("button", { name: "Select source snippet.png" }).hover();
  await page.getByRole("button", { name: "Add effect after snippet.png on snippet.png" }).click();
  await pickEffectFromPopover(page, "Color to alpha");
  await expect(page.getByLabel("Blend mode")).toHaveValue("replace");

  // 2. Scale image (width 40, cubic, 250 px/in)
  await page.getByRole("button", { name: "Select Color to alpha on snippet.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Color to alpha on snippet.png" }).click();
  await pickEffectFromPopover(page, "Scale image");
  await page.getByLabel("Scale width").fill("40");
  await page.getByLabel("Resolution", { exact: true }).fill("250");
  await expect(page.getByLabel("Interpolation")).toHaveValue("cubic");

  // 3. Threshold alpha (0.3)
  await page.getByRole("button", { name: "Select Scale image on snippet.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Scale image on snippet.png" }).click();
  await pickEffectFromPopover(page, "Threshold alpha");
  await page.getByRole("slider", { name: "Threshold alpha amount" }).fill("0.3");

  // 4. Brightness-Contrast (-127)
  await page.getByRole("button", { name: "Select Threshold alpha on snippet.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Threshold alpha on snippet.png" }).click();
  await pickEffectFromPopover(page, "Brightness-Contrast");
  await page.getByRole("slider", { name: "Brightness-Contrast amount" }).fill("-127");

  // 5. Threshold (255, 255 -> black)
  await page.getByRole("button", { name: "Select Brightness-Contrast on snippet.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Brightness-Contrast on snippet.png" }).click();
  await pickEffectFromPopover(page, "Threshold");
  await page.getByRole("slider", { name: "Threshold amount" }).fill("255");
  await page.getByRole("slider", { name: "High threshold" }).fill("255");

  // 6. Crop to content
  await page.getByRole("button", { name: "Select Threshold on snippet.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Threshold on snippet.png" }).click();
  await pickEffectFromPopover(page, "Crop to content");

  // 7. Export step in tree: "{file-name} black.png", compression level 0, transparency enabled
  await page.getByRole("button", { name: "Select Crop to content on snippet.png" }).hover();
  await page.getByRole("button", { name: "Add effect after Crop to content on snippet.png" }).click();
  await pickEffectFromPopover(page, "Export");
  await page.getByLabel("Filename pattern").fill("{file-name} black.png");
  await page.getByRole("slider", { name: "PNG compression level" }).fill("0");

  // Save pipeline to browser JSON storage and verify Export step config is codified in JSON
  await page.getByRole("button", { name: "Pipelines" }).click();
  await page.getByLabel("Pipeline name").fill("GIMP Shirt Pipeline");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Close dialog" }).click();

  const savedRaw = await page.evaluate(() =>
    localStorage.getItem("pixelpipes-saved-pipelines-v1"),
  );
  const savedList = JSON.parse(savedRaw!);
  const exportNode = savedList[0].document.nodes.find(
    (n: { step: { type: string } }) => n.step.type === "export",
  );
  expect(exportNode.step.exportConfig).toMatchObject({
    filenameTemplate: "{file-name} black.png",
    format: "image/png",
    compressionLevel: 0,
    pngTransparency: true,
    metadata: { keepResolution: true },
  });

  // Export selected node and inspect filename, dimensions, pure-black pixels, and pHYs DPI chunk
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export selected" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("snippet black.png");

  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const rawPng = Buffer.concat(chunks);
  const exported = PNG.sync.read(rawPng);

  // Scaled 2x (40x40) then cropped to the 10x10 inner box -> ~20x20
  expect(exported.width).toBeGreaterThanOrEqual(18);
  expect(exported.width).toBeLessThanOrEqual(24);
  expect(exported.height).toBeGreaterThanOrEqual(18);
  expect(exported.height).toBeLessThanOrEqual(24);

  // Center pixel is solid black opaque
  const cx = Math.floor(exported.width / 2);
  const cy = Math.floor(exported.height / 2);
  const ci = (cy * exported.width + cx) * 4;
  expect([
    exported.data[ci],
    exported.data[ci + 1],
    exported.data[ci + 2],
    exported.data[ci + 3],
  ]).toEqual([0, 0, 0, 255]);

  // Verify pHYs chunk (250 ppi) is embedded in exported PNG bytes
  expect(rawPng.includes(Buffer.from("pHYs"))).toBe(true);
  expect(pageErrors).toEqual([]);
});

test("Pastes images from the clipboard onto the canvas and disambiguates duplicate screenshot names", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  const pngBytes = Array.from(samplePngFixture(16, 12));

  const dispatchPaste = (name: string) =>
    page.evaluate(
      ({ bytes, filename }) => {
        const dt = new DataTransfer();
        dt.items.add(
          new File([new Uint8Array(bytes)], filename, { type: "image/png" }),
        );
        const event = new ClipboardEvent("paste", {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        });
        window.dispatchEvent(event);
      },
      { bytes: pngBytes, filename: name },
    );

  // Paste first screenshot ("image.png")
  await dispatchPaste("image.png");
  await expect(page.locator(".tree-node-card.source")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Select source image.png" })).toBeVisible();
  await expect(
    page.locator('[data-slot="toast-title"]', { hasText: "Pasted image.png." }),
  ).toBeVisible();

  // Paste a second screenshot with the same generic name -> disambiguated to "image-2.png"
  await dispatchPaste("image.png");
  await expect(page.locator(".tree-node-card.source")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Select source image-2.png" })).toBeVisible();

  // Does not hijack paste while focused in a text input (e.g. Pipeline name)
  await page.getByRole("button", { name: "Pipelines" }).click();
  await page.getByLabel("Pipeline name").focus();
  await dispatchPaste("ignored.png");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.locator(".tree-node-card.source")).toHaveCount(2);

  expect(pageErrors).toEqual([]);
});

test("Auto-focuses the search input when opening Add effect popover or dialog", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  await addFiles(page, ["focus.png"]);
  await expect(page.locator(".tree-node-card.source")).toHaveCount(1);

  // Clicking '+' (Add effect) auto-focuses the popover search box and hides the redundant "Search all effects" item.
  const addBtn = page.getByRole("button", { name: "Add effect after focus.png on focus.png" });
  const addBoxBefore = (await addBtn.boundingBox())!;
  await page.getByRole("button", { name: "Select source focus.png" }).hover();
  await addBtn.hover();
  const addBoxHovered = (await addBtn.boundingBox())!;
  expect(addBoxHovered).toEqual(addBoxBefore);
  await addBtn.click();
  await expect(page.getByRole("menuitem", { name: /Search all effects/ })).toHaveCount(0);
  const popoverSearch = page.getByRole("textbox", { name: "Search effects" });
  await expect(popoverSearch).toBeVisible();
  await expect(popoverSearch).toBeFocused();
  await page.keyboard.type("gaussian");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Select Gaussian blur on focus.png" })).toBeVisible();

  // Opening the Add effect dialog via keyboard shortcut also auto-focuses its search box.
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  const dialogSearch = page.getByRole("textbox", { name: "Find an adjustment" });
  await expect(dialogSearch).toBeVisible();
  await expect(dialogSearch).toBeFocused();
  await page.keyboard.type("sepia");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Select Sepia on focus.png" })).toBeVisible();

  // Zooming to pixel level reaches up to 6400% and switches images to crisp pixelated rendering.
  const zoomInBtn = page.getByRole("button", { name: "Zoom in" });
  const world = page.locator(".tree-canvas-world");
  for (let i = 0; i < 18; i++) {
    await zoomInBtn.click();
  }
  await expect(world).toHaveAttribute("data-zoom", "64.00");
  await expect(page.getByRole("button", { name: "6400%" })).toBeVisible();
  await expect(page.locator(".tree-node-card.source img")).toHaveCSS(
    "image-rendering",
    "pixelated",
  );
  await expect(page.locator(".tree-node-card.effect img").first()).toHaveCSS(
    "image-rendering",
    "pixelated",
  );

  expect(pageErrors).toEqual([]);
});
