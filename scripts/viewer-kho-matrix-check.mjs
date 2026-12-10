import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const timeoutMs = 30_000;
const route = 'http://127.0.0.1:8080/?viewerPreview=1';
const locThanhKey = 'bamboo_tracker_xuong1_loc_thanh_v1';
const exportKey = 'bamboo_tracker_x1_kho_exports_v1';
const desktopViewport = { width: 1440, height: 810 };
const mobileViewport = { width: 432, height: 768 };

const result = {
  verdict: 'FAIL',
  route,
  fixture: {
    locThanhKey,
    exportKey,
    materials: ['Vầu', 'Nứa'],
    exports: [],
  },
  desktop: {},
  mobile: {},
  screenshots: {},
  errors: [],
};

let browser;

function error(viewport, step, value) {
  result.errors.push({
    viewport,
    step,
    message: value instanceof Error ? value.message : String(value),
  });
}

async function click(page, locator) {
  await locator.waitFor({ state: 'visible', timeout: timeoutMs });
  try {
    await locator.click({ timeout: timeoutMs });
  } catch {
    await locator.evaluate(el => el.click());
  }
}

async function navigate(page, viewportName) {
  try {
    const desktopNav = page.locator('#nav-kanban');
    if (await desktopNav.count() && await desktopNav.isVisible()) {
      await click(page, desktopNav);
    } else {
      const mobileNav = page.locator('.mobile-bottom-nav [data-target="kanban-view"]').first();
      await click(page, mobileNav);
    }
    await page.waitForTimeout(500);

    await click(page, page.locator('#stage-ws-x1'));
    await page.waitForTimeout(500);

    const card = page.locator('[data-x2-card="x1-kho-card"]');
    await card.waitFor({ state: 'attached', timeout: timeoutMs });
    await card.evaluate(el => el.click());
    await page.waitForTimeout(700);

    await click(page, page.locator('[data-x1-kho-export-open="xuat"]'));
    await page.waitForTimeout(500);

    const material = page.locator('#x1-kho-export-material');
    await material.waitFor({ state: 'visible', timeout: timeoutMs });
    await material.selectOption({ label: 'Vầu' });
    await material.evaluate(el => el.dispatchEvent(new Event('change', { bubbles: true })));
    await page.waitForTimeout(500);

    const lengthChips = page.locator('button[data-x1-kho-matrix-length]');
    const widthChips = page.locator('button[data-x1-kho-matrix-width]');
    await lengthChips.first().waitFor({ state: 'visible', timeout: timeoutMs });
    await widthChips.first().waitFor({ state: 'visible', timeout: timeoutMs });
    const lengthCount = await lengthChips.count();
    const widthCount = await widthChips.count();
    if (lengthCount < 2) throw new Error('Expected at least two length chips');
    if (widthCount < 1) throw new Error('Expected at least one width chip');
    const beforeGridRows = await page.locator('.x1-kho-matrix-grid-row').count();
    const beforeGridCells = await page.locator('.x1-kho-matrix-grid-cell[data-x1-kho-matrix-card]').count();
    const secondLength = Number(await lengthChips.nth(1).getAttribute('data-x1-kho-matrix-length'));
    const lastWidth = Number(await widthChips.last().getAttribute('data-x1-kho-matrix-width'));
    const beforeChipClick = await page.evaluate(async () => {
      const { state } = await import('/js/state.js');
      return {
        lengths: state.x1KhoExportForm ? [...(state.x1KhoExportForm.lengths || [])] : [],
        widths: state.x1KhoExportForm ? [...(state.x1KhoExportForm.widths || [])] : [],
      };
    });
    await lengthChips.nth(1).click({ timeout: timeoutMs });
    await page.waitForTimeout(700);
    await widthChips.last().click({ timeout: timeoutMs });
    await page.waitForTimeout(700);

    const probe = await page.evaluate(async () => {
      const select = document.querySelector('#x1-kho-export-material');
      const declare = document.querySelector('.x1-kho-matrix-declare');
      const exportForm = document.querySelector('#x1-kho-export-form');
      const options = select
        ? [...select.options].map(option => ({ value: option.value, label: option.textContent.trim() }))
        : [];
      const xuong2 = await import('/js/xuong2.js');
      const stateModule = await import('/js/state.js');
      const state = stateModule.state;

      const captureState = () => ({
        x1KhoExportForm: state.x1KhoExportForm
          ? JSON.parse(JSON.stringify(state.x1KhoExportForm))
          : null,
        summary: (() => {
          const value = xuong2.x1WarehouseStockSummary();
          return {
            totalKg: value && value.totalKg,
            groupCount: value && Array.isArray(value.groups) ? value.groups.length : 0,
          };
        })(),
      });

      const before = captureState();
      if (typeof xuong2.x1KhoSetMatrixMaterial !== 'function') {
        throw new Error('x1KhoSetMatrixMaterial is not available');
      }
      const after = captureState();
      const summary = xuong2.x1WarehouseStockSummary();
      const materials = xuong2.x1KhoMatrixMaterial(summary);
      const width = xuong2.x1KhoMatrixWidth('Vầu', summary);
      const len = xuong2.x1KhoMatrixLen('Vầu', summary);
      const summaryExport = after.summary;
      return {
        selected: select ? select.value : '',
        before,
        after,
        hasDataMatrixMaterial: !!document.querySelector('[data-x1-kho-matrix-material]'),
        hasIdExportSize: !!document.querySelector('#x1-kho-export-size'),
        declareOuterHTML: declare ? declare.outerHTML.slice(0, 3000) : '',
        exportFormOuterHTML: exportForm ? exportForm.outerHTML.slice(0, 500) : '',
        options,
        summary: summaryExport,
        materials,
        len,
        width,
        moduleProbe: {
          summaryType: typeof xuong2.x1WarehouseStockSummary,
          materialType: typeof xuong2.x1KhoMatrixMaterial,
          lenType: typeof xuong2.x1KhoMatrixLen,
          widthType: typeof xuong2.x1KhoMatrixWidth,
        },
        lengthChips: [...document.querySelectorAll('[data-x1-kho-matrix-length]')].map(el => el.textContent.trim()),
        widthChips: [...document.querySelectorAll('[data-x1-kho-matrix-width]')].map(el => el.textContent.trim()),
        matrixCards: [...document.querySelectorAll('[data-x1-kho-matrix-card]')].map(el => el.getAttribute('data-x1-kho-matrix-card')),
        matrixGrid: !!document.querySelector('.x1-kho-matrix-grid'),
        matrixGridHead: !!document.querySelector('.x1-kho-matrix-grid-head'),
        hasActiveLengthTitle: !!document.querySelector('.x1-kho-matrix-grid-active'),
        hasMaterialZone: !!document.querySelector('.x1-kho-matrix-material-zone'),
        hasLengthZone: !!document.querySelector('.x1-kho-matrix-length-zone'),
        hasWidthZone: !!document.querySelector('.x1-kho-matrix-width-zone'),
        matrixGridRows: document.querySelectorAll('.x1-kho-matrix-grid-row').length,
        matrixGridCells: document.querySelectorAll('.x1-kho-matrix-grid-cell[data-x1-kho-matrix-card]').length,
        formVisible: !!document.querySelector('#x1-kho-export-form.show'),
      };
    });

    const screenshotPath = `tmp-viewer/kho-matrix-${viewportName}.png`;
    await page.screenshot({ path: screenshotPath, fullPage: false, timeout: timeoutMs });
    result.screenshots[viewportName] = screenshotPath;
    result[viewportName] = probe;
    result[viewportName].beforeGridRows = beforeGridRows;
    result[viewportName].beforeGridCells = beforeGridCells;
    result[viewportName].beforeChipClick = beforeChipClick;
    result[viewportName].secondLength = secondLength;
    result[viewportName].lastWidth = lastWidth;
  } catch (value) {
    error(viewportName, 'navigate-or-probe', value);
  }
}

await mkdir('tmp-viewer', { recursive: true });

try {
  browser = await chromium.launch({ headless: true, timeout: timeoutMs });
  const context = await browser.newContext({
    viewport: desktopViewport,
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(timeoutMs);
  page.setDefaultNavigationTimeout(timeoutMs);

  await page.addInitScript(({ locThanhKey, exportKey }) => {
    localStorage.setItem(locThanhKey, JSON.stringify([
      {
        id: 'fixture-vau',
        date: '2026-12-09',
        srcType: 'Vầu',
        mode: 'loc-thanh',
        matrixRows: [
          { width: 12, len: 1200, weights: { A: 100, A1: 50, B: 25 } },
          { width: 10, len: 1300, weights: { A: 90, A1: 45, B: 20 } },
        ],
      },
      {
        id: 'fixture-nua',
        date: '2026-12-09',
        srcType: 'Nứa',
        mode: 'loc-thanh',
        matrixRows: [
          { width: 10, len: 1200, weights: { A: 80, A1: 40, B: 20 } },
        ],
      },
    ]));
    localStorage.setItem(exportKey, JSON.stringify([]));
  }, { locThanhKey, exportKey });

  await page.goto(route, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
  await page.waitForFunction(() => document.body?.dataset?.viewerPreview === '1', null, { timeout: timeoutMs });
  await navigate(page, 'desktop');

  await page.setViewportSize(mobileViewport);
  await page.goto(route, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
  await page.waitForFunction(() => document.body?.dataset?.viewerPreview === '1', null, { timeout: timeoutMs });
  await navigate(page, 'mobile');

  await context.close();
} catch (value) {
  error('setup', 'browser', value);
} finally {
  await browser?.close();
}

const desktopOk = result.desktop?.selected === 'Vầu' &&
  result.desktop?.hasDataMatrixMaterial === true &&
  result.desktop?.hasIdExportSize === true &&
  !!result.desktop?.declareOuterHTML &&
  !!result.desktop?.exportFormOuterHTML &&
  result.desktop?.options?.some(option => option.label === 'Vầu') &&
  result.desktop?.options?.some(option => option.label === 'Nứa') &&
  result.desktop?.lengthChips?.length > 0 &&
  result.desktop?.widthChips?.length > 0 &&
  result.desktop?.len?.length > 0 &&
  result.desktop?.width?.length > 0 &&
  result.desktop?.matrixGrid === true &&
  result.desktop?.matrixGridHead === true &&
  result.desktop?.hasMaterialZone === true &&
  result.desktop?.hasActiveLengthTitle === true &&
  result.desktop?.hasLengthZone === true &&
  result.desktop?.hasWidthZone === true &&
  result.desktop?.matrixGridRows > 0 &&
  result.desktop?.matrixGridCells > 0 &&
  result.desktop?.after?.x1KhoExportForm?.activeLength === result.desktop?.secondLength &&
  JSON.stringify(result.desktop?.after?.x1KhoExportForm?.lengths || []) ===
    JSON.stringify([result.desktop?.secondLength]) &&
  result.desktop?.matrixGridRows === 1 &&
  !result.desktop?.after?.x1KhoExportForm?.widths?.includes(result.desktop?.lastWidth) &&
  ((result.desktop?.beforeChipClick?.lengths || []).includes(result.desktop?.secondLength) !==
    (result.desktop?.after?.x1KhoExportForm?.lengths || []).includes(result.desktop?.secondLength)) &&
  ((result.desktop?.beforeChipClick?.widths || []).includes(result.desktop?.lastWidth) !==
    (result.desktop?.after?.x1KhoExportForm?.widths || []).includes(result.desktop?.lastWidth)) &&
  result.desktop?.matrixGridCells !== result.desktop?.beforeGridCells &&
  (result.desktop?.after?.x1KhoExportForm?.lengths?.length || 0) >= 1 &&
  (result.desktop?.after?.x1KhoExportForm?.widths?.length || 0) >= 1;
const mobileOk = result.mobile?.selected === 'Vầu' &&
  result.mobile?.hasDataMatrixMaterial === true &&
  result.mobile?.hasIdExportSize === true &&
  !!result.mobile?.declareOuterHTML &&
  !!result.mobile?.exportFormOuterHTML &&
  result.mobile?.options?.some(option => option.label === 'Vầu') &&
  result.mobile?.options?.some(option => option.label === 'Nứa') &&
  result.mobile?.lengthChips?.length > 0 &&
  result.mobile?.widthChips?.length > 0 &&
  result.mobile?.len?.length > 0 &&
  result.mobile?.width?.length > 0 &&
  result.mobile?.matrixGrid === true &&
  result.mobile?.matrixGridHead === true &&
  result.mobile?.hasMaterialZone === true &&
  result.mobile?.hasActiveLengthTitle === true &&
  result.mobile?.hasLengthZone === true &&
  result.mobile?.hasWidthZone === true &&
  result.mobile?.matrixGridRows > 0 &&
  result.mobile?.matrixGridCells > 0 &&
  result.mobile?.after?.x1KhoExportForm?.activeLength === result.mobile?.secondLength &&
  JSON.stringify(result.mobile?.after?.x1KhoExportForm?.lengths || []) ===
    JSON.stringify([result.mobile?.secondLength]) &&
  result.mobile?.matrixGridRows === 1 &&
  !result.mobile?.after?.x1KhoExportForm?.widths?.includes(result.mobile?.lastWidth) &&
  ((result.mobile?.beforeChipClick?.lengths || []).includes(result.mobile?.secondLength) !==
    (result.mobile?.after?.x1KhoExportForm?.lengths || []).includes(result.mobile?.secondLength)) &&
  ((result.mobile?.beforeChipClick?.widths || []).includes(result.mobile?.lastWidth) !==
    (result.mobile?.after?.x1KhoExportForm?.widths || []).includes(result.mobile?.lastWidth)) &&
  result.mobile?.matrixGridCells !== result.mobile?.beforeGridCells &&
  (result.mobile?.after?.x1KhoExportForm?.lengths?.length || 0) >= 1 &&
  (result.mobile?.after?.x1KhoExportForm?.widths?.length || 0) >= 1;
const screenshotsOk = !!result.screenshots.desktop && !!result.screenshots.mobile;
const desktopStateOk = result.desktop?.before?.x1KhoExportForm != null &&
  result.desktop?.after?.x1KhoExportForm != null &&
  result.desktop?.after?.summary?.totalKg !== undefined;
const mobileStateOk = result.mobile?.before?.x1KhoExportForm != null &&
  result.mobile?.after?.x1KhoExportForm != null &&
  result.mobile?.after?.summary?.totalKg !== undefined;
result.verdict = desktopOk && mobileOk && screenshotsOk &&
  desktopStateOk && mobileStateOk && result.errors.length === 0 ? 'PASS' : 'FAIL';
result.reason = JSON.stringify({
  before: result.desktop?.before?.x1KhoExportForm ?? null,
  after: result.desktop?.after?.x1KhoExportForm ?? null,
  len: result.desktop?.len ?? null,
  width: result.desktop?.width ?? null,
});
if (result.verdict !== 'PASS') {
  process.exitCode = 1;
}

process.stdout.write(`${JSON.stringify(result)}\n`);
