import { chromium, expect } from "@playwright/test";
const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(process.env.APP_URL || "http://localhost:5173");
  await expect(page.locator(".canvas-mode")).toContainText("Live preview");
  await expect(page.locator(".main-image")).toHaveJSProperty(
    "naturalWidth",
    1600,
  );
  const originalPreview = await page.locator(".main-image").getAttribute("src");
  await page.locator("#step-value").fill("-50");
  await expect(page.locator(".value-badge").first()).toHaveText("-50");
  await expect
    .poll(() => page.locator(".main-image").getAttribute("src"))
    .not.toBe(originalPreview);
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await page
    .getByRole("button", { name: "Add a step", exact: false })
    .first()
    .click();
  await page.getByPlaceholder("Find an adjustment…").fill("saturation");
  await page.locator(".operation-list button").click();
  await expect(page.locator(".property-intro h1")).toHaveText("Saturation");
  await expect(page.locator(".pipeline-node")).toHaveCount(7);
  await page
    .getByRole("button", { name: "Move step earlier", exact: true })
    .click();
  await expect(page.locator(".node-title>span").nth(4)).toHaveText(
    "Saturation",
  );
  await page.getByRole("button", { name: "Delete selected step" }).click();
  await expect(page.locator(".pipeline-node")).toHaveCount(6);
  await page.getByRole("button", { name: "Undo (⌘Z)", exact: true }).click();
  await expect(page.locator(".pipeline-node")).toHaveCount(7);
  await page.getByRole("button", { name: "Redo (⌘⇧Z)", exact: true }).click();
  await expect(page.locator(".pipeline-node")).toHaveCount(6);
  await page.getByRole("button", { name: "Zoom pipeline out" }).click();
  await expect(page.locator(".pipeline-percent")).toHaveText("85%");
  await page
    .getByRole("button", { name: "Toggle original preview", exact: false })
    .click();
  await expect(page.locator(".original-label")).toBeVisible();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("dune-study.png");
  expect(await download.failure()).toBeNull();
  await page
    .getByRole("button", { name: "Source images", exact: true })
    .click();
  await expect(page.locator(".files-panel")).toBeVisible();
  await page.locator("input[type=file]").setInputFiles("public/dunes.jpg");
  await expect(page.locator(".filename")).toHaveText("dunes.jpg");
  await page.reload();
  await expect(page.locator(".pipeline-node")).toHaveCount(6);
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.locator(".main-image")).toBeVisible();
  expect(errors).toEqual([]);
  console.log(
    "Browser checks passed: adjustment, bypass, add, reorder, delete, undo/redo, zoom, comparison, full-resolution export, import, persistence, tablet layout.",
  );
} finally {
  await browser.close();
}
