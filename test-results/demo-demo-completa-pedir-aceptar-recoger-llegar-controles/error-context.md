# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: demo.spec.ts >> demo completa: pedir, aceptar, recoger, llegar, controles
- Location: e2e/demo.spec.ts:84:1

# Error details

```
TimeoutError: locator.click: Timeout 20000ms exceeded.
Call log:
  - waiting for getByRole('switch', { name: 'Estoy disponible' })
    - locator resolved to <span role="switch" tabindex="-1" data-disabled="" data-unchecked="" data-slot="switch" data-size="default" aria-disabled="true" aria-checked="false" id="base-ui-_R_5clubrb_" aria-label="Estoy disponible" class="peer group/switch relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-all outline-none group-has-[:focus-visible]/field-label:border-transparent group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visib…>…</span>
  - attempting click action
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
    - waiting 20ms
    2 × waiting for element to be visible, enabled and stable
      - element is not enabled
    - retrying click action
      - waiting 100ms
    38 × waiting for element to be visible, enabled and stable
       - element is not enabled
     - retrying click action
       - waiting 500ms
    - waiting for element to be visible, enabled and stable

```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - main [ref=f1e2]:
    - link "HoldMySign" [ref=f1e3] [cursor=pointer]:
      - /url: /
    - generic [ref=f1e4]:
      - heading "Buscando carteleros…" [level=1] [ref=f1e5]
      - paragraph [ref=f1e6]: JUAN VALDEZ SABE MEJOR
    - generic [ref=f1e10]:
      - generic:
        - button "Combinaciones de teclas"
      - region "Mapa" [ref=f1e11]
      - generic [ref=f1e12]:
        - iframe [aria-hidden] [ref=f1e33]
        - link "Abre esta zona en Google Maps (se abre en una nueva ventana)" [ref=f1e35] [cursor=pointer]:
          - /url: https://maps.google.com/maps?ll=-0.94576,-80.74461&z=16&t=m&hl=es&gl=EC&mapclient=apiv3
          - img "Google" [ref=f1e37]
        - generic [ref=f1e38]:
          - button "Combinaciones de teclas" [ref=f1e44] [cursor=pointer]
          - generic [ref=f1e45]: Datos del mapa ©2026 Google
          - link "Términos (se abre en una nueva pestaña)" [ref=f1e54] [cursor=pointer]:
            - /url: https://www.google.com/intl/es_EC/help/terms_maps.html
            - text: Términos
    - list [ref=f1e55]:
      - listitem [ref=f1e56]:
        - generic [ref=f1e57]:
          - generic [ref=f1e58]: Cartelero 1
          - generic [ref=f1e59]: Buscando…
        - generic [aria-hidden] [ref=f1e60]:
          - generic [ref=f1e61]: Aceptado
          - generic [ref=f1e64]: Recogido
          - generic [ref=f1e67]: En el lugar
          - generic [ref=f1e70]: Listo
      - listitem [ref=f1e73]:
        - generic [ref=f1e74]:
          - generic [ref=f1e75]: Cartelero 2
          - generic [ref=f1e76]: Buscando…
        - generic [aria-hidden] [ref=f1e77]:
          - generic [ref=f1e78]: Aceptado
          - generic [ref=f1e81]: Recogido
          - generic [ref=f1e84]: En el lugar
          - generic [ref=f1e87]: Listo
  - region "Notifications alt+T"
  - alert [ref=f1e90]: Buscando carteleros…
```

# Test source

```ts
  25  |       const now = Number(await field.getAttribute("aria-valuenow"));
  26  |       if (now === value) return;
  27  |       await field.press(now < value ? "ArrowRight" : "ArrowLeft");
  28  |     }
  29  |     throw new Error(`No pude llevar el slider a ${value}`);
  30  |   }
  31  |   const type = await field.getAttribute("type");
  32  |   if (type === "range") {
  33  |     await field.evaluate((el, v) => {
  34  |       const input = el as HTMLInputElement;
  35  |       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, String(v));
  36  |       input.dispatchEvent(new Event("input", { bubbles: true }));
  37  |       input.dispatchEvent(new Event("change", { bubbles: true }));
  38  |     }, value);
  39  |     return;
  40  |   }
  41  |   const tag = await field.evaluate((el) => el.tagName);
  42  |   if (tag === "SELECT") return void (await field.selectOption(String(value)));
  43  |   await field.fill(String(value));
  44  | }
  45  | 
  46  | async function signUp(page: Page, door: string, email: string, extra?: { name: string; phone: string }) {
  47  |   await page.getByRole("button", { name: door, exact: true }).click();
  48  |   const signUpBtn = page.getByRole("button", { name: UI.signUp, exact: true });
  49  |   // Algunas UIs muestran primero "Entrar"; "Crear cuenta" cambia de modo y luego envía.
  50  |   if (!(await page.getByLabel(LABELS.email).isVisible().catch(() => false))) await signUpBtn.click();
  51  |   if (extra && !(await page.getByLabel(LABELS.fullName).isVisible().catch(() => false))) await signUpBtn.click();
  52  |   if (extra) {
  53  |     await page.getByLabel(LABELS.fullName).fill(extra.name);
  54  |     await page.getByLabel(LABELS.phone).fill(extra.phone);
  55  |   }
  56  |   await page.getByLabel(LABELS.email).fill(email);
  57  |   await page.getByLabel(LABELS.password).fill("Demo-HMS-2026!");
  58  |   await signUpBtn.click();
  59  |   await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
  60  | }
  61  | 
  62  | /** Sube la foto y pulsa el botón de la acción, sin depender del orden exacto de la UI. */
  63  | async function photoAction(page: Page, buttonName: string) {
  64  |   const btn = page.getByRole("button", { name: buttonName, exact: true }).first();
  65  |   const input = page.getByLabel(LABELS.photo).first();
  66  |   if (await input.count()) {
  67  |     await input.setInputFiles(PHOTO);
  68  |     await btn.click();
  69  |   } else {
  70  |     const chooser = page.waitForEvent("filechooser", { timeout: 5_000 }).catch(() => null);
  71  |     await btn.click();
  72  |     const fc = await chooser;
  73  |     if (fc) await fc.setFiles(PHOTO);
  74  |     else {
  75  |       await page.getByLabel(LABELS.photo).first().setInputFiles(PHOTO);
  76  |       if (await btn.isVisible().catch(() => false)) await btn.click();
  77  |     }
  78  |   }
  79  | }
  80  | 
  81  | let client: BrowserContext, holder: BrowserContext;
  82  | let cPage: Page, hPage: Page;
  83  | 
  84  | test("demo completa: pedir, aceptar, recoger, llegar, controles", async ({ browser, baseURL }) => {
  85  |   client = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  86  |   holder = await browser.newContext({
  87  |     viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true,
  88  |     geolocation: north(300), permissions: ["geolocation", "notifications"],
  89  |   });
  90  |   cPage = await client.newPage();
  91  |   hPage = await holder.newPage();
  92  | 
  93  |   await test.step("1. Cliente crea su cuenta por «Quiero un cartel»", async () => {
  94  |     await cPage.goto(`${ROUTES.login}?rol=cliente`);
  95  |     await signUp(cPage, UI.doorClient, `cliente+${stamp}@holdmysign.test`);
  96  |   });
  97  | 
  98  |   await test.step("2. Cliente pide un cartel grande en el Café Almagro, 2 h, $10 → $84", async () => {
  99  |     await cPage.goto(`${ROUTES.order}?demo=1&lat=${CAFE.lat}&lng=${CAFE.lng}`);
  100 |     await cPage.getByRole("button", { name: UI.radius.door, exact: true }).click();
  101 |     await cPage.getByRole("button", { name: UI.step1Cta, exact: true }).click();
  102 |     await cPage.getByTestId(TEST_IDS.formatCard("large")).click();
  103 |     await cPage.getByLabel(LABELS.message).fill("JUAN VALDEZ SABE MEJOR");
  104 |     await cPage.getByRole("button", { name: UI.step2Cta, exact: true }).click();
  105 |     const hoursBtn = cPage.getByRole("button", { name: "2 h", exact: true });
  106 |     if (await hoursBtn.count()) await hoursBtn.click();
  107 |     else await setNumber(cPage.getByLabel(LABELS.hours), 2);
  108 |     await setNumber(cPage.getByLabel(LABELS.offer), 10);
  109 |     await expect(cPage.getByTestId(TEST_IDS.total)).toContainText("84");
  110 |     await cPage.getByRole("button", { name: UI.payCta(84), exact: true }).click();
  111 |     await expect(cPage).toHaveURL(/\/pedido\//, { timeout: 20_000 });
  112 |     await expect(cPage.getByTestId(TEST_IDS.trackTitle)).toContainText(UI.trackSearching);
  113 |   });
  114 | 
  115 |   await test.step("3. Cartelero crea su cuenta por «Quiero hacer dinero» con nombre y teléfono", async () => {
  116 |     await hPage.goto(`${ROUTES.login}?rol=cartelero`);
  117 |     await signUp(hPage, UI.doorHolder, `cartelero+${stamp}@holdmysign.test`, { name: "Juan Prueba", phone: "0991234567" });
  118 |     await expect(hPage).toHaveURL(new RegExp(ROUTES.holder));
  119 |   });
  120 | 
  121 |   await test.step("4. Cartelero activa notificaciones, se pone disponible y acepta un puesto", async () => {
  122 |     await hPage.goto(`${ROUTES.holder}?demo=1`);
  123 |     await hPage.getByRole("button", { name: UI.enablePush, exact: true }).click();
  124 |     const sw = hPage.getByRole("switch", { name: UI.available });
> 125 |     await sw.click();
      |              ^ TimeoutError: locator.click: Timeout 20000ms exceeded.
  126 |     await expect(sw).toBeChecked();
  127 |     const card = hPage.getByTestId(TEST_IDS.orderCard).filter({ hasText: "JUAN VALDEZ" }).first();
  128 |     await expect(card).toBeVisible({ timeout: 20_000 });
  129 |     await card.click();
  130 |     await hPage.getByRole("button", { name: UI.acceptSlot, exact: true }).click();
  131 |   });
  132 | 
  133 |   await test.step("5. Cliente ve el puesto aceptado sin recargar", async () => {
  134 |     await expect(cPage.locator(`[data-testid^="slot-status-"][data-status="accepted"]`).first()).toBeVisible({ timeout: 20_000 });
  135 |   });
  136 | 
  137 |   await test.step("6. Cartelero confirma que recogió el cartel con foto", async () => {
  138 |     await photoAction(hPage, UI.pickedUp);
  139 |     await expect(cPage.locator(`[data-testid^="slot-status-"][data-status="picked_up"]`).first()).toBeVisible({ timeout: 20_000 });
  140 |   });
  141 | 
  142 |   await test.step("7. A 40 m «Ya llegué» falla y muestra la distancia", async () => {
  143 |     await holder.setGeolocation(north(40));
  144 |     await photoAction(hPage, UI.arrived);
  145 |     await expect(hPage.getByText(/Estás a \d+ m del punto\. Acércate a 20 m\./)).toBeVisible({ timeout: 15_000 });
  146 |   });
  147 | 
  148 |   await test.step("8. A 5 m «Ya llegué» pasa y el cliente lo ve verificado", async () => {
  149 |     await holder.setGeolocation(north(5));
  150 |     await photoAction(hPage, UI.arrived);
  151 |     await expect(cPage.locator(`[data-testid^="slot-status-"][data-status="on_site"]`).first()).toBeVisible({ timeout: 20_000 });
  152 |     await expect(cPage.getByText(UI.verified).first()).toBeVisible({ timeout: 20_000 });
  153 |   });
  154 | 
  155 |   await test.step("9. Llega el primer control (modo demo), el cartelero sube la foto y el cliente la ve", async () => {
  156 |     await expect(hPage.getByText(UI.checkTitle).first()).toBeVisible({ timeout: 100_000 });
  157 |     await photoAction(hPage, UI.checkCta);
  158 |     await expect(cPage.locator(`[data-testid="${TEST_IDS.checkRow}"][data-status="passed"]`).first()).toBeVisible({ timeout: 30_000 });
  159 |   });
  160 | 
  161 |   await test.step("10. Deja pasar el segundo control y aparece la penalización", async () => {
  162 |     await expect(cPage.locator(`[data-testid="${TEST_IDS.checkRow}"][data-status="missed"]`).first()).toBeVisible({ timeout: 200_000 });
  163 |     await expect(cPage.getByTestId(TEST_IDS.penalty).first()).toBeVisible({ timeout: 30_000 });
  164 |   });
  165 | 
  166 |   console.log(`OK contra ${baseURL}`);
  167 | });
  168 | 
```