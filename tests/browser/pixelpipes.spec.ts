import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  dispatchFileDrag,
  downloadPng,
  transparentPngFixture,
} from "./helpers";

const duneImage = fileURLToPath(
  new URL("../../apps/pixelpipes/public/dunes.jpg", import.meta.url),
);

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
  const buffer = await readFile(duneImage);
  await page.locator('input[type="file"]').setInputFiles(
    names.map((name) => ({ name, mimeType: "image/jpeg", buffer })),
  );
}

test("Pixelpipes table editing, column lifecycle, geometry, and exports", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await expect(page.locator(".rendered-cell img")).toHaveCount(4);
  await expect(page.getByLabel("Editor view")).toHaveCount(0);
  await expectMatrix(page, 1, 4);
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
  // Shortcuts are ignored while a form control has focus.
  await exposure.blur();
  await page.keyboard.press("Control+z");
  await expect(exposure).toHaveValue("1");
  // With Shift held, browsers report the key as "Z".
  await page.keyboard.press("Control+Shift+Z");
  await expect(exposure).toHaveValue("1.05");

  await addFiles(page, ["one.jpg", "two.jpg", "three.jpg"]);
  await expectMatrix(page, 4, 4);
  await page.getByRole("button", { name: "Remove two.jpg" }).click();
  await expectMatrix(page, 3, 4);
  await page.getByRole("button", { name: "Remove desert-dunes.jpg" }).click();
  await expectMatrix(page, 2, 4);

  await page.setViewportSize({ width: 700, height: 760 });
  const scroll = page.locator(".batch-scroll");
  await scroll.evaluate((element) => (element.scrollLeft = 400));
  await expectMatrix(page, 2, 4);
  const sticky = await page.locator(".pipeline-table tbody th").first().boundingBox();
  const scrollBox = await scroll.boundingBox();
  expect(Math.abs(sticky!.x - scrollBox!.x)).toBeLessThan(1);
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.getByRole("button", { name: "Remove one.jpg" }).click();
  await expectMatrix(page, 1, 4);
  await page.getByRole("button", { name: "Remove three.jpg" }).click();
  await expectMatrix(page, 0, 4);
  for (const effect of ["Exposure", "Contrast", "Temperature", "Film grain"]) {
    await page.getByRole("button", { name: `Delete ${effect}` }).click();
  }
  await expectMatrix(page, 0, 0);
  await expect(page.locator(".pipeline-empty")).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("Pixelpipes accepts dropped images and preserves transparent pixels", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  const file = {
    name: "alpha.png",
    mimeType: "image/png",
    buffer: transparentPngFixture(),
  };
  await dispatchFileDrag(page, ".batch-workspace", "dragenter", file);
  await expect(page.getByText("Add images to your pipeline")).toBeVisible();
  await dispatchFileDrag(page, ".batch-workspace", "drop", file);
  await expect(page.getByRole("button", { name: "Select alpha.png" })).toBeVisible();
  await expect(page.locator(".source-cell")).toHaveCount(2);
  await page.getByRole("button", { name: "Select alpha.png" }).click();
  const exported = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
  expect([exported.width, exported.height]).toEqual([2, 1]);
  expect([exported.data[3], exported.data[7]]).toEqual([0, 127]);
  expect(pageErrors).toEqual([]);
});
