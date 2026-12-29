import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { devOrganizationName, devPeople } from "../../src/dev/world.ts";

import { visit, waitForHydration } from "./visit.test-support.ts";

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

test("signed out, an unknown page asks for a sign-in and an unknown API path is a 404", async ({
  request,
}) => {
  const page = await request.get("/no-existe", { maxRedirects: 0 });
  expect(page.headers()["location"]).toContain("/ingresar");
  expect((await request.get("/api/no-existe", { maxRedirects: 0 })).status()).toBe(404);
});

test("an admin signs in, pairs the office computer and answers a message", async ({
  page,
}, testInfo) => {
  const errors = watchErrors(page);

  await visit(page, "/ingresar");
  await page.getByRole("combobox", { name: "Miembro" }).click();
  await page.getByRole("option", { name: devPeople.admin.name }).click();
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).not.toHaveURL(/\/ingresar/);
  await waitForHydration(page);

  const sidebar = page.getByRole("complementary");
  const computer = sidebar.getByRole("link", { name: "Computadora" });
  const signOut = page.getByRole("menuitem", { name: "Cerrar sesión" });
  await sidebar.getByRole("button", { name: devOrganizationName }).click();
  await expect(signOut).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(signOut).toBeHidden();
  await sidebar.getByRole("link", { name: "WhatsApp" }).click();
  await expect(computer.getByText("Sin conectar", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Crear código" }).click();
  const address = await page.getByText(/^http\S+\/grimstroke\//).innerText();
  const shownCode = page.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  await expect(shownCode).toBeVisible();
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

    await sidebar.getByRole("link", { name: "Conversaciones" }).click();
    await page.getByRole("link", { name: /^Taller Prueba/ }).click();
    await page.getByRole("textbox", { name: "Respuesta" }).fill("¿Pasás a buscarlo?");
    await page.getByRole("button", { name: "Enviar", exact: true }).click();
    // The contact's own answer, which only the live channel can bring to an open page.
    const conversation = page.getByRole("region", { name: "Conversación", exact: true });
    await expect(conversation.getByText("Recibí: ¿Pasás a buscarlo?")).toBeVisible();
    await expect(conversation.getByText("Leído", { exact: true })).toBeAttached();
  } finally {
    fake.kill();
  }

  expect(errors).toEqual([]);
});
