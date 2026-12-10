import { defineConfig, devices } from "@playwright/test";

const remote = process.env.E2E_BASE_URL;
const port = 3010;

export default defineConfig({
  testDir: "./e2e",
  reporter: [["list"]],
  use: {
    baseURL: remote ?? `http://localhost:${port}`,
    ...devices["Pixel 7"],
    locale: "es-EC",
    timezoneId: "America/Guayaquil",
    actionTimeout: 20_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: remote
    ? undefined
    : { command: `pnpm build && pnpm start -p ${port}`, port, timeout: 240_000, reuseExistingServer: true },
});
