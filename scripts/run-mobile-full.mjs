// The one-off full mobile audit: all six viewports (360x640, 375x667, 390x844, 412x915, 768x1024, 1440x900). Cross-platform (no cross-env needed).
import { spawnSync } from "node:child_process";

const r = spawnSync("npx", ["playwright", "test", "mobile.spec", ...process.argv.slice(2)], { stdio: "inherit", shell: true, env: { ...process.env, MOBILE_FULL: "1" } });
process.exit(r.status ?? 1);
