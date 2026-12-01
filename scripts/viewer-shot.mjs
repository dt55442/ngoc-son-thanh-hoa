import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = process.argv[2] || 'http://127.0.0.1:8080';
const outputPath = 'tmp-viewer/viewer-desktop.png';
const timeoutMs = 15_000;

let browser;

try {
  await mkdir('tmp-viewer', { recursive: true });
  browser = await chromium.launch({
    headless: true,
    timeout: timeoutMs,
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(timeoutMs);
  page.setDefaultNavigationTimeout(timeoutMs);

  await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: timeoutMs,
  });
  await page.screenshot({
    path: outputPath,
    fullPage: false,
    timeout: timeoutMs,
  });
} finally {
  await browser?.close();
}
