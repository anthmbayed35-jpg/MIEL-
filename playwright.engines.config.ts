import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/**
 * The mobile suite on the Firefox and WebKit (Safari / iOS engine) builds of Playwright, against the same production build and servers as
 * the default config:  npm run test:mobile:engines   (needs `npx playwright install firefox webkit` once).
 * The default config pins the installed Edge channel, so this one does not inherit `use`.
 */
export default defineConfig({
  testDir: base.testDir,
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  timeout: base.timeout,
  webServer: base.webServer,
  use: { baseURL: base.use?.baseURL },
  testMatch: /mobile\.spec\.ts/,
  projects: [
    { name: "webkit", use: { browserName: "webkit" } },
    { name: "firefox", use: { browserName: "firefox" } },
  ],
});
