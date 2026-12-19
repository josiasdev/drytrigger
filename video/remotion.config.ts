import { Config } from "@remotion/cli/config";
import { existsSync } from "fs";

const candidates = [
  process.env.REMOTION_BROWSER_EXECUTABLE,
  `${process.env.HOME}/.cache/remotion-chrome/chrome`,
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean) as string[];

const browser = candidates.find((p) => existsSync(p));
if (browser) {
  Config.setBrowserExecutable(browser);
}
