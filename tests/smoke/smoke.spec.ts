import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { devPeople } from "../../src/dev/world.ts";

const fakeGrimstroke = fileURLToPath(new URL("../../scripts/fake-grimstroke.ts", import.meta.url));

/** Every uncaught error and console error of the page, from now on. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`uncaught: ${error.stack ?? error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(`console: ${message.text()} (${message.location().url})`);
    }
  });
  return errors;
}

// A click before React has taken a loaded page over does nothing, so the first one on
// each loaded page is made again until its result shows.
test("an admin signs in and pairs the office computer", async ({ page }, testInfo) => {
  const errors = watchErrors(page);

  await page.goto("/ingresar");
  const admin = page.getByRole("option", { name: devPeople.admin.name });
  await expect(async () => {
    await page.getByRole("combobox", { name: "Miembro" }).click();
    await expect(admin).toBeVisible({ timeout: 1000 });
  }).toPass();
  await admin.click();
  await page.getByRole("button", { name: "Ingresar" }).click();

  const sidebar = page.getByRole("complementary");
  const computer = sidebar.getByRole("link", { name: "Computadora" });
  await sidebar.getByRole("link", { name: "WhatsApp" }).click();
  await expect(computer.getByText("Sin conectar", { exact: true })).toBeVisible();

  const shownCode = page.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  // A refusal ends the retries too, so a second code cannot hide it.
  const answer = shownCode.or(page.getByRole("alert"));
  await expect(async () => {
    if (!(await answer.isVisible())) {
      await page.getByRole("button", { name: "Crear código" }).click({ timeout: 1000 });
    }
    await expect(answer).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(shownCode).toBeVisible();
  const address = await page.getByText(/^http\S+\/grimstroke\//).innerText();
  const code = await shownCode.innerText();

  // It saves its pairing under its working directory: not over the developer's own.
  const cwd = testInfo.outputPath("grimstroke");
  mkdirSync(cwd, { recursive: true });
  const fake = spawn(
    process.execPath,
    ["--import", import.meta.resolve("tsx"), fakeGrimstroke, address, code],
    { cwd, stdio: "inherit" },
  );
  try {
    await expect(
      page.getByRole("heading", { name: "La computadora está conectada" }),
    ).toBeVisible();
    await expect(computer.getByText("Conectada", { exact: true })).toBeVisible();
  } finally {
    fake.kill();
  }

  expect(errors).toEqual([]);
});
