/**
 * Prueba de punta a punta de la demo (pnpm test:demo).
 * La escribe el PM, que no construyó las pantallas. Todo texto sale del contrato.
 * Local:     pnpm test:demo                     (levanta la app en :3010)
 * Publicada: E2E_BASE_URL=https://holdmysign.uxnodes.com pnpm test:demo
 */
import { test, expect, type Page, type BrowserContext, type Locator } from "@playwright/test";
import path from "node:path";
import { UI, LABELS, TEST_IDS, PLACES, ROUTES } from "../src/lib/contract";

const PHOTO = path.join(__dirname, "fixtures", "cartel-juan-valdez.jpg");
const CAFE = PLACES.cafeAlmagro;
const M_PER_DEG_LAT = 111_320;
const north = (meters: number) => ({ latitude: CAFE.lat + meters / M_PER_DEG_LAT, longitude: CAFE.lng, accuracy: 5 });
const stamp = Date.now();

test.describe.configure({ mode: "serial" });
test.setTimeout(8 * 60_000);

async function setNumber(field: Locator, value: number) {
  const role = await field.getAttribute("role");
  if (role === "slider") {
    await field.focus();
    for (let i = 0; i < 60; i++) {
      const now = Number(await field.getAttribute("aria-valuenow"));
      if (now === value) return;
      await field.press(now < value ? "ArrowRight" : "ArrowLeft");
    }
    throw new Error(`No pude llevar el slider a ${value}`);
  }
  const type = await field.getAttribute("type");
  if (type === "range") {
    await field.evaluate((el, v) => {
      const input = el as HTMLInputElement;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(v));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
    return;
  }
  const tag = await field.evaluate((el) => el.tagName);
  if (tag === "SELECT") return void (await field.selectOption(String(value)));
  await field.fill(String(value));
}

async function signUp(page: Page, door: string, email: string, extra?: { name: string; phone: string }) {
  await page.getByRole("button", { name: door, exact: true }).click();
  const signUpBtn = page.getByRole("button", { name: UI.signUp, exact: true });
  // Algunas UIs muestran primero "Entrar"; "Crear cuenta" cambia de modo y luego envía.
  if (!(await page.getByLabel(LABELS.email).isVisible().catch(() => false))) await signUpBtn.click();
  if (extra && !(await page.getByLabel(LABELS.fullName).isVisible().catch(() => false))) await signUpBtn.click();
  if (extra) {
    await page.getByLabel(LABELS.fullName).fill(extra.name);
    await page.getByLabel(LABELS.phone).fill(extra.phone);
  }
  await page.getByLabel(LABELS.email).fill(email);
  await page.getByLabel(LABELS.password).fill("Demo-HMS-2026!");
  await signUpBtn.click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
}

/** Sube la foto y pulsa el botón de la acción, sin depender del orden exacto de la UI. */
async function photoAction(page: Page, buttonName: string) {
  const btn = page.getByRole("button", { name: buttonName, exact: true }).first();
  const input = page.getByLabel(LABELS.photo).first();
  if (await input.count()) {
    await input.setInputFiles(PHOTO);
    await btn.click();
  } else {
    const chooser = page.waitForEvent("filechooser", { timeout: 5_000 }).catch(() => null);
    await btn.click();
    const fc = await chooser;
    if (fc) await fc.setFiles(PHOTO);
    else {
      await page.getByLabel(LABELS.photo).first().setInputFiles(PHOTO);
      if (await btn.isVisible().catch(() => false)) await btn.click();
    }
  }
}

let client: BrowserContext, holder: BrowserContext;
let cPage: Page, hPage: Page;

test("demo completa: pedir, aceptar, recoger, llegar, controles", async ({ browser, baseURL }) => {
  client = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  holder = await browser.newContext({
    viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true,
    geolocation: north(300), permissions: ["geolocation", "notifications"],
  });
  cPage = await client.newPage();
  hPage = await holder.newPage();

  await test.step("1. Cliente crea su cuenta por «Quiero un cartel»", async () => {
    await cPage.goto(`${ROUTES.login}?rol=cliente`);
    await signUp(cPage, UI.doorClient, `cliente+${stamp}@holdmysign.test`);
  });

  await test.step("2. Cliente pide un cartel grande en el Café Almagro, 2 h, $10 → $84", async () => {
    await cPage.goto(`${ROUTES.order}?demo=1&lat=${CAFE.lat}&lng=${CAFE.lng}`);
    await cPage.getByRole("button", { name: UI.radius.door, exact: true }).click();
    await cPage.getByRole("button", { name: UI.step1Cta, exact: true }).click();
    await cPage.getByTestId(TEST_IDS.formatCard("large")).click();
    await cPage.getByLabel(LABELS.message).fill("JUAN VALDEZ SABE MEJOR");
    await cPage.getByRole("button", { name: UI.step2Cta, exact: true }).click();
    const hoursBtn = cPage.getByRole("button", { name: "2 h", exact: true });
    if (await hoursBtn.count()) await hoursBtn.click();
    else await setNumber(cPage.getByLabel(LABELS.hours), 2);
    await setNumber(cPage.getByLabel(LABELS.offer), 10);
    await expect(cPage.getByTestId(TEST_IDS.total)).toContainText("84");
    await cPage.getByRole("button", { name: UI.payCta(84), exact: true }).click();
    await expect(cPage).toHaveURL(/\/pedido\//, { timeout: 20_000 });
    await expect(cPage.getByTestId(TEST_IDS.trackTitle)).toContainText(UI.trackSearching);
  });

  await test.step("3. Cartelero crea su cuenta por «Quiero hacer dinero» con nombre y teléfono", async () => {
    await hPage.goto(`${ROUTES.login}?rol=cartelero`);
    await signUp(hPage, UI.doorHolder, `cartelero+${stamp}@holdmysign.test`, { name: "Juan Prueba", phone: "0991234567" });
    await expect(hPage).toHaveURL(new RegExp(ROUTES.holder));
  });

  await test.step("4. Cartelero activa notificaciones, se pone disponible y acepta un puesto", async () => {
    await hPage.goto(`${ROUTES.holder}?demo=1`);
    await hPage.getByRole("button", { name: UI.enablePush, exact: true }).click();
    const sw = hPage.getByRole("switch", { name: UI.available });
    await sw.click();
    await expect(sw).toBeChecked();
    const card = hPage.getByTestId(TEST_IDS.orderCard).filter({ hasText: "JUAN VALDEZ" }).first();
    await expect(card).toBeVisible({ timeout: 20_000 });
    await card.click();
    await hPage.getByRole("button", { name: UI.acceptSlot, exact: true }).click();
  });

  await test.step("5. Cliente ve el puesto aceptado sin recargar", async () => {
    await expect(cPage.locator(`[data-testid^="slot-status-"][data-status="accepted"]`).first()).toBeVisible({ timeout: 20_000 });
  });

  await test.step("6. Cartelero confirma que recogió el cartel con foto", async () => {
    await photoAction(hPage, UI.pickedUp);
    await expect(cPage.locator(`[data-testid^="slot-status-"][data-status="picked_up"]`).first()).toBeVisible({ timeout: 20_000 });
  });

  await test.step("7. A 40 m «Ya llegué» falla y muestra la distancia", async () => {
    await holder.setGeolocation(north(40));
    await photoAction(hPage, UI.arrived);
    await expect(hPage.getByText(/Estás a \d+ m del punto\. Acércate a 20 m\./)).toBeVisible({ timeout: 15_000 });
  });

  await test.step("8. A 5 m «Ya llegué» pasa y el cliente lo ve verificado", async () => {
    await holder.setGeolocation(north(5));
    await photoAction(hPage, UI.arrived);
    await expect(cPage.locator(`[data-testid^="slot-status-"][data-status="on_site"]`).first()).toBeVisible({ timeout: 20_000 });
    await expect(cPage.getByText(UI.verified).first()).toBeVisible({ timeout: 20_000 });
  });

  await test.step("9. Llega el primer control (modo demo), el cartelero sube la foto y el cliente la ve", async () => {
    await expect(hPage.getByText(UI.checkTitle).first()).toBeVisible({ timeout: 100_000 });
    await photoAction(hPage, UI.checkCta);
    await expect(cPage.locator(`[data-testid="${TEST_IDS.checkRow}"][data-status="passed"]`).first()).toBeVisible({ timeout: 30_000 });
  });

  await test.step("10. Deja pasar el segundo control y aparece la penalización", async () => {
    await expect(cPage.locator(`[data-testid="${TEST_IDS.checkRow}"][data-status="missed"]`).first()).toBeVisible({ timeout: 200_000 });
    await expect(cPage.getByTestId(TEST_IDS.penalty).first()).toBeVisible({ timeout: 30_000 });
  });

  console.log(`OK contra ${baseURL}`);
});
