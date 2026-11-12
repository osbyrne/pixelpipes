import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { downloadPng } from "./helpers";

async function exportNode(page: import("@playwright/test").Page, name: string) {
  await page.getByRole("button", { name: `Select ${name} variation` }).first().click();
  return downloadPng(page, () =>
    page.getByRole("button", { name: "Export selected" }).click(),
  );
}

test("Pixeltree branching, history, and selected export", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Every image can take a different path." })).toBeVisible();
  await expect(page.getByLabel("Editor view")).toHaveCount(0);

  const buffer = await readFile(
    fileURLToPath(new URL("../../apps/pixelpipes/public/dunes.jpg", import.meta.url)),
  );
  await page.locator('input[type="file"]').first().setInputFiles([
    { name: "tree-photo.jpg", mimeType: "image/jpeg", buffer },
  ]);
  await expect(page.locator(".tree-node-card.source")).toHaveCount(1);

  const addChild = async (effect: string) => {
    await page.locator("#child-operation").selectOption(effect);
    await page.getByRole("button", { name: "Add child effect" }).click();
  };
  await addChild("exposure");
  await addChild("contrast");
  await page.getByRole("button", { name: "Select Exposure variation" }).click();
  await addChild("temperature");
  await expect(page.locator(".tree-node-card")).toHaveCount(4);
  await expect(page.locator(".tree-node-card img")).toHaveCount(4);

  const contrast = page.getByRole("button", { name: "Select Contrast variation" });
  const temperature = page.getByRole("button", { name: "Select Temperature variation" });
  const contrastUrl = await contrast.locator("img").getAttribute("src");
  const temperatureUrl = await temperature.locator("img").getAttribute("src");
  const contrastPixelsBefore = await exportNode(page, "Contrast");
  const temperaturePixelsBefore = await exportNode(page, "Temperature");
  await temperature.click();
  await page.getByRole("slider", { name: "Temperature amount" }).fill("-50");
  await expect.poll(() => temperature.locator("img").getAttribute("src")).not.toBe(temperatureUrl);
  await expect(contrast.locator("img")).toHaveAttribute("src", contrastUrl!);
  const temperaturePixelsAfter = await exportNode(page, "Temperature");
  const contrastPixelsAfterSiblingEdit = await exportNode(page, "Contrast");
  expect(contrastPixelsAfterSiblingEdit.data.equals(contrastPixelsBefore.data)).toBe(true);
  expect(temperaturePixelsAfter.data.equals(temperaturePixelsBefore.data)).toBe(false);

  await page.getByRole("button", { name: "Select Exposure variation" }).click();
  await page.getByRole("slider", { name: "Exposure amount" }).fill("1");
  await expect.poll(() => contrast.locator("img").getAttribute("src")).not.toBe(contrastUrl);
  await expect.poll(() => temperature.locator("img").getAttribute("src")).not.toBe(temperatureUrl);
  const contrastPixelsAfterAncestorEdit = await exportNode(page, "Contrast");
  const temperaturePixelsAfterAncestorEdit = await exportNode(page, "Temperature");
  expect(contrastPixelsAfterAncestorEdit.data.equals(contrastPixelsBefore.data)).toBe(false);
  expect(temperaturePixelsAfterAncestorEdit.data.equals(temperaturePixelsAfter.data)).toBe(false);

  await temperature.click();
  await page.getByRole("button", { name: "Duplicate variation" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(4);
  await page.getByRole("button", { name: "Delete branch" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(3);
  await page.getByRole("button", { name: "Undo tree edit" }).click();
  await expect(page.locator(".tree-node-card.effect")).toHaveCount(4);

  const decoded = await exportNode(page, "Temperature");
  const sourceDimensions = await page.locator(".tree-node-card.source img").evaluate(
    (image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight],
  );
  expect([decoded.width, decoded.height]).toEqual(sourceDimensions);
  expect(pageErrors).toEqual([]);
});

test("Pixeltree keeps missing roots and relinks them explicitly after reload", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  const buffer = await readFile(
    fileURLToPath(new URL("../../apps/pixelpipes/public/dunes.jpg", import.meta.url)),
  );
  await page.locator('input[type="file"]').first().setInputFiles([
    { name: "tree-photo.jpg", mimeType: "image/jpeg", buffer },
  ]);
  await page.locator("#child-operation").selectOption("exposure");
  await page.getByRole("button", { name: "Add child effect" }).click();
  await expect(page.locator(".tree-node-card.effect img")).toHaveCount(1);

  await page.reload();
  await expect(page.getByText("Missing source")).toBeVisible();
  await page.getByRole("button", { name: "Select source tree-photo.jpg" }).click();
  await expect(page.getByRole("button", { name: "Relink image" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export selected" })).toBeDisabled();
  await page.getByRole("button", { name: "Relink image" }).click();
  await page.locator('input[type="file"]').nth(1).setInputFiles({
    name: "relinked-photo.jpg",
    mimeType: "image/jpeg",
    buffer,
  });
  await expect.poll(() => page.locator(".tree-toast").innerText()).toContain("Relinked");
  await expect(page.getByRole("button", { name: "Select source relinked-photo.jpg" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export selected" })).toBeEnabled();
  await expect(page.locator(".tree-node-card.effect img")).toHaveCount(1);
  await expect(pageErrors).toEqual([]);
});
