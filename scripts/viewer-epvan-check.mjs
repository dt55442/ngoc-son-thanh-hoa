import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const timeoutMs = 30_000;
const defaultRoute = 'http://127.0.0.1:8080/?viewerPreview=1';

function previewRoute(value) {
  try {
    const url = new URL(value || defaultRoute);
    url.searchParams.set('viewerPreview', '1');
    return url.toString();
  } catch {
    return defaultRoute;
  }
}

const route = previewRoute(process.argv[2]);
const desktopViewport = { width: 1440, height: 810 };
const mobileViewport = { width: 432, height: 768 };

const result = {
  route,
  viewports: {
    desktop: desktopViewport,
    mobile: mobileViewport,
  },
  loginGate: true,
  loginGateByViewport: {
    desktop: true,
    mobile: true,
  },
  cardFound: true,
  cardFoundByViewport: {
    desktop: false,
    mobile: false,
  },
  chartFound: true,
  chartFoundByViewport: {
    desktop: false,
    mobile: false,
  },
  canvasSize: {
    desktop: null,
    mobile: null,
  },
  canvasDataUrlBytes: {
    desktop: 0,
    mobile: 0,
  },
  lineCanvasVerifiedByViewport: {
    desktop: false,
    mobile: false,
  },
  lineCanvasVerified: false,
  screenshots: {
    desktop: null,
    mobile: null,
  },
  verdict: 'NOT_VERIFIED',
  errors: [],
};

let browser;

function addError(viewport, step, error) {
  result.errors.push({
    viewport,
    step,
    message: error instanceof Error ? error.message : String(error),
  });
}

async function elementVisible(page, selector) {
  const locator = page.locator(selector);
  try {
    return await locator.count() > 0 && await locator.isVisible();
  } catch {
    return false;
  }
}

async function isLoginGateClosed(page) {
  const login = page.locator('#modal-login');
  if (await login.count() === 0) return true;
  return !(await login.isVisible());
}

async function clickVisible(locator, timeout = timeoutMs) {
  await locator.waitFor({ state: 'visible', timeout });
  try {
    await locator.click({ timeout });
  } catch {
    try {
      await locator.click({ force: true, timeout });
    } catch {
      await locator.evaluate((element) => element.click());
    }
  }
}

async function inspectPreview(page, viewportName) {
  await page.waitForTimeout(1_000);

  const preview = await page.evaluate(() => ({
    viewerPreview: document.body?.dataset?.viewerPreview || null,
  }));

  const loginClosed = await isLoginGateClosed(page);
  const previewOk = preview.viewerPreview === '1';
  result.loginGateByViewport[viewportName] = loginClosed && previewOk;

  try {
    const desktopNav = page.locator('#nav-kanban');
    if (await desktopNav.count() > 0 && await desktopNav.isVisible()) {
      await clickVisible(desktopNav);
    } else {
      const mobileNav = page.locator('.mobile-bottom-nav [data-target="kanban-view"]').first();
      if (await mobileNav.count() > 0 && await mobileNav.isVisible()) {
        await clickVisible(mobileNav);
      } else {
        throw new Error('Không tìm thấy nút Công đoạn desktop hoặc mobile');
      }
    }

    await page.waitForTimeout(800);

    if (viewportName === 'mobile') {
      const kanban = page.locator('#kanban-view');
      if (await kanban.count() > 0) {
        const kanbanVisible = await kanban.isVisible();
        if (!kanbanVisible) {
          await page.evaluate(() => {
            document.querySelectorAll('.view-panel').forEach((panel) => {
              panel.classList.remove('active');
            });
            document.getElementById('kanban-view')?.classList.add('active');
          });
          await page.waitForTimeout(500);
        }
      }
    }

    const stage = page.locator('#stage-ws-x2');
    if (await stage.count() > 0) {
      try {
        await clickVisible(stage);
      } catch (error) {
        if (viewportName !== 'mobile') throw error;
        await stage.evaluate((element) => element.click());
        await page.waitForTimeout(500);
      }
    } else {
      throw new Error('Không tìm thấy #stage-ws-x2');
    }

    const card = page.locator('[data-x2-card="x2-ep-van-card"]');
    if (await card.count() > 0) {
      await card.waitFor({ state: 'attached', timeout: timeoutMs });
      result.cardFoundByViewport[viewportName] = await card.isVisible();
      if (await card.isVisible()) {
        await clickVisible(card);
      } else {
        await card.evaluate((element) => element.click());
      }
    } else {
      throw new Error('Không tìm thấy thẻ Ép Ván');
    }

    const chartTab = page.locator('#x2-epv-tab-chart');
    await chartTab.waitFor({ state: 'attached', timeout: timeoutMs });
    if (await chartTab.isVisible()) {
      await clickVisible(chartTab);
    } else {
      await chartTab.evaluate((element) => element.click());
    }

    const chart = page.locator('#press-chart');
    await chart.waitFor({ state: 'visible', timeout: timeoutMs });
    await page.waitForFunction(() => {
      const canvas = document.querySelector('#press-chart');
      if (!canvas) return false;
      const rect = canvas.getBoundingClientRect();
      return !canvas.hidden &&
        canvas.width > 0 &&
        canvas.height > 0 &&
        rect.width > 0 &&
        rect.height > 0;
    }, null, { timeout: timeoutMs });

    const canvasSize = await chart.evaluate((canvas) => {
      const rect = canvas.getBoundingClientRect();
      return {
        width: canvas.width,
        height: canvas.height,
        cssWidth: Math.round(rect.width),
        cssHeight: Math.round(rect.height),
      };
    });

    result.canvasSize[viewportName] = canvasSize;
    result.chartFoundByViewport[viewportName] =
      await elementVisible(page, '#press-chart') &&
      canvasSize.width > 0 &&
      canvasSize.height > 0 &&
      canvasSize.cssWidth > 0 &&
      canvasSize.cssHeight > 0;

    const canvasExists = await chart.count() > 0;
    const canvasVisible = canvasExists && await chart.isVisible();

    if (canvasVisible) {
      if (viewportName === 'mobile') {
        await chart.evaluate((canvas) => {
          canvas.scrollIntoView({ block: 'center', inline: 'center' });
        });
        await page.waitForTimeout(300);
      }

      const canvasProbe = await chart.evaluate((canvas) => {
        const minimumDataUrlLength = 1_000;
        let dataUrl = '';
        let nonEmptyPixels = 0;
        let opaqueOrColoredPixels = 0;

        try {
          dataUrl = canvas.toDataURL('image/png');
          const context = canvas.getContext('2d');
          if (context) {
            const width = canvas.width;
            const height = canvas.height;
            const sampleColumns = 7;
            const sampleRows = 7;
            for (let row = 0; row < sampleRows; row += 1) {
              for (let column = 0; column < sampleColumns; column += 1) {
                const x = Math.min(width - 1, Math.max(0, Math.floor((column + 0.5) * width / sampleColumns)));
                const y = Math.min(height - 1, Math.max(0, Math.floor((row + 0.5) * height / sampleRows)));
                const pixel = context.getImageData(x, y, 1, 1).data;
                if (pixel[3] > 0) nonEmptyPixels += 1;
                if (pixel[3] > 0 && (pixel[0] < 245 || pixel[1] < 245 || pixel[2] < 245)) {
                  opaqueOrColoredPixels += 1;
                }
              }
            }
          }
        } catch (error) {
          return {
            dataUrlLength: 0,
            dataUrlBytesApprox: 0,
            nonEmptyPixels,
            opaqueOrColoredPixels,
            error: error instanceof Error ? error.message : String(error),
          };
        }

        const commaIndex = dataUrl.indexOf(',');
        const base64Length = commaIndex >= 0 ? dataUrl.length - commaIndex - 1 : 0;
        return {
          dataUrlLength: dataUrl.length,
          dataUrlBytesApprox: Math.round(base64Length * 3 / 4),
          nonEmptyPixels,
          opaqueOrColoredPixels,
          passesLength: dataUrl.length >= minimumDataUrlLength,
          error: null,
        };
      });

      result.canvasDataUrlBytes[viewportName] = canvasProbe.dataUrlBytesApprox;
      result.lineCanvasVerifiedByViewport[viewportName] =
        !canvasProbe.error &&
        canvasProbe.passesLength &&
        canvasProbe.nonEmptyPixels > 0 &&
        canvasProbe.opaqueOrColoredPixels > 0;

      await chart.screenshot({
        path: `tmp-viewer/epvan-${viewportName}.png`,
        timeout: timeoutMs,
      });
      result.screenshots[viewportName] =
        `tmp-viewer/epvan-${viewportName}.png`;
    } else {
      if (!canvasExists) {
        if (await card.count() > 0 && await card.isVisible()) {
          await card.screenshot({
            path: `tmp-viewer/epvan-${viewportName}.png`,
            timeout: timeoutMs,
          });
          result.screenshots[viewportName] =
            `tmp-viewer/epvan-${viewportName}.png`;
          addError(viewportName, 'canvas-fallback', 'Canvas không tồn tại; đã chụp thẻ Ép Ván thay thế');
        } else {
          addError(viewportName, 'canvas-fallback', 'Canvas không tồn tại và thẻ Ép Ván không visible');
        }
      } else {
        addError(viewportName, 'canvas', 'Canvas #press-chart tồn tại nhưng không visible');
      }
    }
  } catch (error) {
    addError(viewportName, 'interact', error);
  }
}

try {
  await mkdir('tmp-viewer', { recursive: true });
  browser = await chromium.launch({
    headless: true,
    timeout: timeoutMs,
  });

  const context = await browser.newContext({
    viewport: desktopViewport,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(timeoutMs);
  page.setDefaultNavigationTimeout(timeoutMs);

  await page.goto(route, {
    waitUntil: 'domcontentloaded',
    timeout: timeoutMs,
  });
  await page.waitForFunction(
    () => document.body?.dataset?.viewerPreview === '1',
    null,
    { timeout: timeoutMs },
  );
  await inspectPreview(page, 'desktop');

  await page.setViewportSize(mobileViewport);
  await page.goto(route, {
    waitUntil: 'domcontentloaded',
    timeout: timeoutMs,
  });
  await page.waitForFunction(
    () => document.body?.dataset?.viewerPreview === '1',
    null,
    { timeout: timeoutMs },
  );
  await inspectPreview(page, 'mobile');

  await context.close();
} catch (error) {
  addError('setup', 'browser', error);
} finally {
  await browser?.close();
}

result.loginGate =
  result.loginGateByViewport.desktop &&
  result.loginGateByViewport.mobile;
result.cardFound =
  result.cardFoundByViewport.desktop &&
  result.cardFoundByViewport.mobile;
result.chartFound =
  result.chartFoundByViewport.desktop &&
  result.chartFoundByViewport.mobile;
result.lineCanvasVerified =
  result.lineCanvasVerifiedByViewport.desktop &&
  result.lineCanvasVerifiedByViewport.mobile &&
  Boolean(result.screenshots.desktop) &&
  Boolean(result.screenshots.mobile);

result.verdict =
  result.loginGate &&
  result.cardFound &&
  result.chartFound &&
  result.lineCanvasVerified &&
  result.canvasSize.desktop &&
  result.canvasSize.mobile &&
  result.screenshots.desktop &&
  result.screenshots.mobile &&
  result.errors.length === 0
    ? 'VERIFIED'
    : 'NOT_VERIFIED';

process.stdout.write(JSON.stringify(result));
