import { chromium, type Browser } from "playwright";

/**
 * Launches a headless Chromium-family browser, falling back to local Edge or Chrome
 * when Playwright's bundled browser binary is unavailable.
 */
export async function launchBrowser(): Promise<Browser> {
  try {
    return await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
  } catch (err) {
    for (const channel of ["msedge", "chrome"] as const) {
      try {
        return await chromium.launch({
          headless: true,
          channel,
          args: ["--no-sandbox", "--disable-dev-shm-usage"],
        });
      } catch {
        // Try next channel
      }
    }
    throw err;
  }
}
