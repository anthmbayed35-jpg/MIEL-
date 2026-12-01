import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/**
 * The mobile suite on the Firefox and WebKit (Safari / iOS engine) builds of Playwright, against the same production build and servers as
 * the default config:  npm run test:mobile:engines   (needs `npx playwright install firefox webkit` once).
 */
export default defineConfig({
  ...base,
  testMatch: /mobile\.spec\.ts/,
  projects: [
    { name: "webkit", use: { browserName: "webkit", channel: undefined } },
    { name: "firefox", use: { browserName: "firefox", channel: undefined } },
  ],
});
