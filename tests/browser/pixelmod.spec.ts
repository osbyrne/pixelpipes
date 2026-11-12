import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { downloadPng, transparentPngFixture } from "./helpers";

const duneImage = fileURLToPath(
  new URL("../../apps/pixelmod/public/dunes.jpg", import.meta.url),
);

test("Pixelmod editing, history, image tabs, and full-resolution export", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Classical image editor" })).toBeVisible();
  await expect(page.locator(".main-image")).toBeVisible();
  await expect(page.getByLabel("Editor view")).toHaveCount(0);

  await page.getByRole("button", { name: /Toggle original preview/ }).click();
  await expect(page.locator(".original-label")).toHaveText("ORIGINAL");
  await page.getByRole("button", { name: /Toggle original preview/ }).click();

  await page.locator(".step-select").filter({ hasText: "Exposure" }).click();
  const exposure = page.getByRole("slider", { name: "Exposure amount" });
  const sourceDimensions = await page.locator(".main-image").evaluate(
    (image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight],
  );
  const beforeEdit = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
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

  await page.getByRole("button", { name: /Add a step/ }).click();
  await page.getByRole("button", { name: /Vignette/ }).last().click();
  const steps = page.locator(".step-select");
  await expect(steps).toHaveCount(5);
  await page.locator(".step-select").filter({ hasText: "Film grain" }).click();
  await page.getByRole("button", { name: "Move step earlier" }).click();
  await expect(steps.nth(2)).toContainText("Film grain");
  await page.locator(".step-select").filter({ hasText: "Vignette" }).click();
  await page.getByRole("button", { name: "Delete selected step" }).click();
  await expect(steps).toHaveCount(4);

  const buffer = await readFile(duneImage);
  await page.locator('input[type="file"]').setInputFiles([
    { name: "second.jpg", mimeType: "image/jpeg", buffer },
    { name: "third.jpg", mimeType: "image/jpeg", buffer },
  ]);
  await expect(page.locator(".photo-tab-select")).toHaveCount(3);
  await page.getByRole("button", { name: "Select second.jpg" }).click();
  await expect(page.locator(".main-image")).toHaveAttribute("alt", /second\.jpg/);
  await page.getByRole("button", { name: "Remove second.jpg" }).click();
  await expect(page.locator(".photo-tab-select")).toHaveCount(2);

  await page.setViewportSize({ width: 700, height: 820 });
  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasHorizontalOverflow).toBe(false);
  expect(pageErrors).toEqual([]);
});

test("Pixelmod preserves PNG alpha through the shared renderer and export", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "alpha.png",
    mimeType: "image/png",
    buffer: transparentPngFixture(),
  });
  await page.getByRole("button", { name: "Select alpha.png" }).click();
  const exported = await downloadPng(page, async () => {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.getByRole("button", { name: "Download image" }).click();
  });
  expect([exported.width, exported.height]).toEqual([2, 1]);
  expect([exported.data[3], exported.data[7]]).toEqual([0, 127]);
  expect(pageErrors).toEqual([]);
});
