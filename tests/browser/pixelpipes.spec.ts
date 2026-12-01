import { expect, test, type Page } from "@playwright/test";
import {
  dispatchFileDrag,
  downloadPng,
  samplePngFixture,
  transparentPngFixture,
} from "./helpers";

async function expectMatrix(page: Page, images: number, effects: number) {
  await expect(page.locator(".source-cell")).toHaveCount(images);
  await expect(page.locator(".pipeline-effect-row")).toHaveCount(effects);
  await expect(page.locator(".rendered-cell")).toHaveCount(images * effects);
  await expect
    .poll(() =>
      page.locator(".pipeline-table").evaluate((table: HTMLTableElement) => {
        const header = table.tHead!.rows[0];
        const rows = [header, ...table.tBodies[0].rows];
        const reference = Array.from(header.cells).map((cell) =>
          cell.getBoundingClientRect(),
        );
        const imageIds = Array.from(header.cells)
          .slice(1)
          .map((cell) => cell.getAttribute("data-image-id"));
        const errors: string[] = [];
        for (const [rowIndex, row] of rows.entries()) {
          if (row.cells.length !== header.cells.length)
            errors.push(`row ${rowIndex}: cell count mismatch`);
          for (const [columnIndex, cell] of Array.from(row.cells).entries()) {
            const rect = cell.getBoundingClientRect();
            if (
              !reference[columnIndex] ||
              Math.abs(rect.x - reference[columnIndex].x) > 1 ||
              Math.abs(rect.width - reference[columnIndex].width) > 1
            )
              errors.push(`row ${rowIndex}, column ${columnIndex}: misaligned`);
            if (
              rowIndex > 0 &&
              columnIndex > 0 &&
              cell.getAttribute("data-image-id") !== imageIds[columnIndex - 1]
            )
              errors.push(`row ${rowIndex}, column ${columnIndex}: wrong image`);
            if (Math.abs(rect.top - row.getBoundingClientRect().top) > 1)
              errors.push(`row ${rowIndex}, column ${columnIndex}: wrong row`);
          }
          if (
            rowIndex > 0 &&
            row.getBoundingClientRect().top <
              rows[rowIndex - 1].getBoundingClientRect().bottom - 1
          )
            errors.push(`row ${rowIndex}: overlaps prior row`);
        }
        return errors;
      }),
    )
    .toEqual([]);
}

async function addFiles(page: Page, names: string[]) {
  const buffer = samplePngFixture();
  await page.locator('input[type="file"]').setInputFiles(
    names.map((name) => ({ name, mimeType: "image/png", buffer })),
  );
}

async function pickEffectFromPopover(page: Page, effectName: string) {
  await page
    .locator(".effect-picker-popover")
    .getByRole("menuitem", { name: new RegExp(`^${effectName}`) })
    .click();
}

test("Effect canvas supports pan/zoom, hover + pipe insertion, hover + branching, and syncs with Pipes", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  // App starts empty on the Tree/Canvas view with 0 images and 0 effects.
  await expect(page.locator(".tree-empty")).toBeVisible();
  await expect(page.locator("#child-operation")).toHaveCount(0);

  // Import two images onto the canvas.
  await addFiles(page, ["first.png", "second.png"]);
  await expect(page.locator(".tree-node-card.source")).toHaveCount(2);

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

  // Insert Temperature IN BETWEEN Exposure and Contrast via the hover + button on the pipe!
  const pipeBtn = page.getByRole("button", { name: "Insert effect before Contrast on first.png" });
  await pipeBtn.focus();
  await pipeBtn.click();
  await pickEffectFromPopover(page, "Temperature");
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(6);
  await expect(page.locator(".tree-node-card img")).toHaveCount(8);

  // Spawn a brand-new sibling branch (Saturation) off Exposure via Exposure's hover + handle!
  await page.getByRole("button", { name: "Select Exposure on first.png" }).hover();
  await page.getByRole("button", { name: "Add new branch from Exposure on first.png" }).click();
  await pickEffectFromPopover(page, "Saturation");
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(8);
  await expect(page.locator(".tree-node-card img")).toHaveCount(10);

  // Test zoom & pan on the canvas viewport.
  const world = page.locator(".tree-canvas-world");
  await expect(world).toHaveAttribute("data-zoom", "1.00");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(world).toHaveAttribute("data-zoom", "1.15");
  await page.getByRole("button", { name: "115%" }).click();
  await expect(world).toHaveAttribute("data-zoom", "1.00");

  const viewportBox = (await page.locator(".tree-canvas-viewport").boundingBox())!;
  const panBefore = Number(await world.getAttribute("data-pan-x"));
  await page.mouse.move(viewportBox.x + viewportBox.width - 30, viewportBox.y + viewportBox.height - 30);
  await page.mouse.down();
  await page.mouse.move(viewportBox.x + viewportBox.width - 130, viewportBox.y + viewportBox.height - 80);
  await page.mouse.up();
  const panAfter = Number(await world.getAttribute("data-pan-x"));
  expect(panAfter).toBeLessThan(panBefore - 50);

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
  await page.getByRole("slider", { name: "Exposure amount" }).fill("1");
  await expect.poll(() => contrastCard.locator("img").getAttribute("src")).not.toBe(contrastUrlBefore);

  // Direct export of selected branch from Tree inspector.
  await satFirstCard.click();
  const treeExport = await downloadPng(page, () =>
    page.getByRole("button", { name: "Export selected" }).click(),
  );
  const sourceDimensions = await page.locator(".tree-node-card.source img").first().evaluate(
    (image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight],
  );
  expect([treeExport.width, treeExport.height]).toEqual(sourceDimensions);

  // Switch to Pipes view — inserted Temperature and branched Saturation both appear cleanly!
  await page.getByRole("radio", { name: "Pipes" }).click();
  await expect(page.getByRole("radiogroup", { name: "Active branch" })).toBeVisible();
  await expectMatrix(page, 2, 2); // Exposure -> Saturation
  await page.getByRole("radio", { name: "Contrast" }).click();
  await expectMatrix(page, 2, 3); // Exposure -> Temperature -> Contrast

  // Undo/redo works seamlessly across views.
  await page.getByRole("radio", { name: "Tree" }).click();
  await satFirstCard.click();
  await page.getByRole("button", { name: "Duplicate variation" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(10);
  await page.getByRole("button", { name: "Delete branch" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(8);
  await page.getByRole("button", { name: "Undo (⌘Z)" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(10);

  expect(pageErrors).toEqual([]);
});

test("Pipes view supports hover + insertion between rows, column lifecycle, geometry, undo/redo, and export", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("radio", { name: "Pipes" }).click();

  await expectMatrix(page, 0, 0);
  await expect(page.locator(".pipeline-empty")).toBeVisible();

  await addFiles(page, ["photo.png"]);
  // Add Exposure then Film grain at the tail, then insert Contrast in between via pipe hover +!
  await page.getByRole("button", { name: "Add effect to end of pipeline" }).click();
  await pickEffectFromPopover(page, "Exposure");
  await page.getByRole("button", { name: "Add effect to end of pipeline" }).click();
  await pickEffectFromPopover(page, "Film grain");
  await expectMatrix(page, 1, 2);

  const insertBetweenRows = page.getByRole("button", { name: "Insert effect before Film grain", exact: true });
  await insertBetweenRows.focus();
  await insertBetweenRows.click();
  await pickEffectFromPopover(page, "Contrast");
  await expectMatrix(page, 1, 3);
  await expect(page.locator(".rendered-cell img")).toHaveCount(3);
  await expect(page.locator(".rendered-cell .image-meta").first()).toContainText("Cached");

  const sourceDimensions = await page.locator(".source-cell img").first().evaluate(
    (image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight],
  );
  const beforeEdit = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
  const exposure = page.getByRole("slider", { name: "Exposure amount" });
  await exposure.fill("1");
  await exposure.focus();
  await exposure.press("ArrowRight");
  const edited = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
  expect(edited.data.equals(beforeEdit.data)).toBe(false);
  expect([edited.width, edited.height]).toEqual(sourceDimensions);

  await page.getByRole("button", { name: "Undo (⌘Z)" }).click();
  await expect(exposure).toHaveValue("1");
  await page.getByRole("button", { name: "Redo (⌘⇧Z)" }).click();
  await expect(exposure).toHaveValue("1.05");
  await exposure.blur();
  await page.keyboard.press("Control+z");
  await expect(exposure).toHaveValue("1");
  await page.keyboard.press("Control+Shift+Z");
  await expect(exposure).toHaveValue("1.05");

  await addFiles(page, ["one.png", "two.png", "three.png"]);
  await expectMatrix(page, 4, 3);
  await page.getByRole("button", { name: "Remove two.png" }).click();
  await expectMatrix(page, 3, 3);
  await page.getByRole("button", { name: "Remove photo.png" }).click();
  await expectMatrix(page, 2, 3);

  await page.setViewportSize({ width: 700, height: 760 });
  const scroll = page.locator(".batch-scroll");
  await scroll.evaluate((element) => (element.scrollLeft = 400));
  await expectMatrix(page, 2, 3);
  const sticky = await page.locator(".pipeline-table tbody th").first().boundingBox();
  const scrollBox = await scroll.boundingBox();
  expect(Math.abs(sticky!.x - scrollBox!.x)).toBeLessThan(1);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("button", { name: "Remove one.png" }).click();
  await expectMatrix(page, 1, 3);
  await page.getByRole("button", { name: "Remove three.png" }).click();
  await expectMatrix(page, 0, 3);
  for (const effect of ["Exposure", "Contrast", "Film grain"]) {
    await page.getByRole("button", { name: `Delete ${effect}` }).click();
  }
  await expectMatrix(page, 0, 0);
  await expect(page.locator(".pipeline-empty")).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("Accepts dropped images across the workspace and preserves transparent pixels", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  const file = {
    name: "alpha.png",
    mimeType: "image/png",
    buffer: transparentPngFixture(),
  };
  await dispatchFileDrag(page, ".workspace-shell", "dragenter", file);
  await expect(page.getByText("Add images to your workspace")).toBeVisible();
  await dispatchFileDrag(page, ".workspace-shell", "drop", file);
  await expect(page.getByRole("button", { name: "Select source alpha.png" })).toBeVisible();

  await page.getByRole("button", { name: "Select source alpha.png" }).hover();
  await page.getByRole("button", { name: "Add effect after alpha.png on alpha.png" }).click();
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
