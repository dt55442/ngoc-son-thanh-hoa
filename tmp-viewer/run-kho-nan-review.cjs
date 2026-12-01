const { chromium } = require("playwright");
const fs = require("node:fs");

(async () => {
  fs.mkdirSync("tmp-viewer", { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let result = {};

  try {
    await page.addInitScript(() => {
      localStorage.setItem(
        "bamboo_tracker_session_v3",
        JSON.stringify({
          id: "usr-admin",
          username: "admin",
          password: "admin123",
          fullname: "Quản trị",
          role: "admin",
          createdAt: "2026-08-01"
        })
      );
    });

    await page.goto("http://127.0.0.1:8080", { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(5000);

    let navClicked = false;
    const navX2 = page.locator("#nav-x2").first();
    if (await navX2.count() && await navX2.isVisible()) {
      await navX2.click();
      navClicked = true;
    } else {
      const targetX2 = page.locator('[data-target="x2-view"]').first();
      if (await targetX2.count() && await targetX2.isVisible()) {
        await targetX2.click();
        navClicked = true;
      }
    }
    await page.waitForTimeout(1000);

    let khoClicked = false;
    const khoCandidates = page.getByText(/Kho Nan|Kho nắn/i);
    for (let i = 0; i < await khoCandidates.count(); i++) {
      const candidate = khoCandidates.nth(i);
      if (await candidate.isVisible()) {
        await candidate.click({ force: true });
        khoClicked = true;
        break;
      }
    }
    await page.waitForTimeout(1000);

    await page.screenshot({ path: "tmp-viewer/kho-nan-final.png", fullPage: true });
    const bodyText = await page.evaluate(() => document.body.innerText || "");
    const mojibake = /[ÃÄÂðâ]|CHÆ¯A|chá»|Äang/u.test(bodyText);
    const markers = [...new Set([
      ...[...bodyText.matchAll(/[ÃÄÂðâ]/gu)].map((match) => match[0]),
      ...["CHÆ¯A", "chá»", "Äang"].filter((marker) => bodyText.includes(marker))
    ])].slice(0, 20);

    const syncItems = await page.evaluate(() => {
      const items = [];
      for (const element of document.querySelectorAll('[id*="sync"], [class*="sync"]')) {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const text = (element.innerText || element.textContent || "").trim();
        if (text && rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none") {
          items.push({
            tag: element.tagName,
            id: element.id,
            className: element.className,
            text: text.slice(0, 300)
          });
        }
      }
      return items;
    });

    let syncShot = "fullPageFallback";
    const syncStatus = page.locator("#sync-status-text").first();
    if (await syncStatus.count() && await syncStatus.isVisible()) {
      await syncStatus.screenshot({ path: "tmp-viewer/sync-status-final.png" });
      syncShot = "element:#sync-status-text";
    } else {
      await page.screenshot({ path: "tmp-viewer/sync-status-final.png", fullPage: true });
    }

    const visibleToasts = await page.evaluate(() => {
      const elements = document.querySelectorAll(
        '.toast, [role="alert"], [role="status"], [class*="toast"], [class*="notification"], [class*="snackbar"]'
      );
      const items = [];
      for (const element of elements) {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const text = (element.innerText || element.textContent || "").trim();
        if (text && rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none") {
          items.push({
            tag: element.tagName,
            id: element.id,
            className: element.className,
            text: text.slice(0, 500)
          });
        }
      }
      return items;
    });

    let toastVisible = false;
    for (const selector of [
      ".toast",
      '[role="alert"]',
      '[role="status"]',
      '[class*="toast"]',
      '[class*="notification"]',
      '[class*="snackbar"]'
    ]) {
      const toast = page.locator(selector).first();
      if (await toast.count() && await toast.isVisible()) {
        await toast.screenshot({ path: "tmp-viewer/login-toast-final.png" });
        toastVisible = true;
        break;
      }
    }

    result = {
      navClicked,
      khoClicked,
      mojibake,
      markers,
      syncStatusText: syncItems.map((item) => item.text),
      syncStatusElements: syncItems,
      syncShot,
      toastVisible,
      toastElements: visibleToasts
    };
  } finally {
    await browser.close();
  }

  console.log(JSON.stringify(result));
})();
