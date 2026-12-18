/**
 * Production build cho Nhà máy Ngọc Sơn Thanh Hóa.
 *
 * - Bundle + minify js/main.js (esbuild, ESM, es2020) -> assets/main-<hash>.js (root)
 * - Minify styles.css -> styles-<hash>.css (root, giữ nguyên url("icons/..."))
 * - Đọc index.src.html (source formatted) -> rewrite link hash + minify -> index.html (root)
 *   (index.src.html KHÔNG bị build ghi đè)
 * - Sinh sw.build.js (root) từ template sw.js gốc, CACHE_NAME dẫn xuất từ nội dung build
 * - Chỉ ghi file sản xuất ra root để GitHub Pages (nhánh main, thư mục gốc) phục vụ trực tiếp
 *
 * Chạy: node scripts/build.cjs  (hoặc npm run build)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const SRC = path.resolve(__dirname, '..');

const STATIC_FILES = ['manifest.json', 'firebase-config.js'];

function sha256(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function walkFiles(dir, baseDir = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, baseDir, out);
    else if (entry.isFile()) out.push(toPosix(path.relative(baseDir, full)));
  }
  return out;
}

function formatArray(name, entries) {
  const lines = entries.map((e) => `  './${e}'`).join(',\n');
  return `const ${name} = [\n${lines}\n];`;
}

const RAW_TAG_RE = /<(script|style|textarea|pre)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;

// Xóa HTML comment ngoài raw block (giữ comment điều kiện <!--[if ...]>).
function stripHtmlComments(html) {
  return html.replace(/<!--(?!\[if)[\s\S]*?-->/g, '');
}

// Minify HTML an toàn:
// - xóa comment ngoài raw block, trim indent đầu/cuối dòng, bỏ dòng trống, GIỮ newline
// - giữ nguyên tuyệt đối nội dung <script>, <style>, <textarea>, <pre>
function minifyHtml(html) {
  // 1. Thay raw block bằng token để không bị trim/strip bên trong
  const rawBlocks = [];
  const tokenized = html.replace(RAW_TAG_RE, (block) => {
    const idx = rawBlocks.length;
    rawBlocks.push(block);
    return `\u0000RAW${idx}\u0000`;
  });

  // 2. Xóa comment ngoài raw block
  const stripped = stripHtmlComments(tokenized);

  // 3. Trim đầu/cuối mỗi dòng, bỏ dòng trống, giữ newline
  const lines = stripped
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  // 4. Khôi phục raw block nguyên văn
  return lines.join('\n').replace(/\u0000RAW(\d+)\u0000/g, (_, i) => rawBlocks[Number(i)]) + '\n';
}

function cleanOldArtifacts() {
  const rootEntries = fs.readdirSync(SRC, { withFileTypes: true });
  for (const entry of rootEntries) {
    if (!entry.isFile()) continue;
    if (/^styles-[A-Za-z0-9]+\.css$/.test(entry.name) || entry.name === 'sw.build.js') {
      fs.rmSync(path.join(SRC, entry.name), { force: true });
    }
  }
  const assetsDir = path.join(SRC, 'assets');
  if (fs.existsSync(assetsDir)) {
    for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
      if (entry.isFile() && /^(main|chunk)-[A-Za-z0-9]+\.js$/.test(entry.name)) {
        fs.rmSync(path.join(assetsDir, entry.name), { force: true });
      }
    }
    if (fs.readdirSync(assetsDir).length === 0) fs.rmdirSync(assetsDir);
  }
}

// esbuild plugin: chỉ thay chuỗi đăng ký SW trong bundle của js/cloud.js,
// giữ nguyên source js/cloud.js cho test.
const swRegisterPlugin = {
  name: 'sw-register-build',
  setup(build) {
    build.onLoad({ filter: /[\\/]js[\\/]cloud\.js$/ }, async (args) => {
      const src = await fs.promises.readFile(args.path, 'utf8');
      if (!src.includes("register('./sw.js'")) {
        throw new Error("js/cloud.js: không tìm thấy register('./sw.js'");
      }
      return {
        contents: src.replace("register('./sw.js'", "register('./sw.build.js'"),
        loader: 'js'
      };
    });
  }
};

async function build() {
  // ── 1. Dọn artifact cũ ở root ────────────────────────────────
  cleanOldArtifacts();

  // ── 2. Bundle + minify JS -> assets/main-<hash>.js (root) ────
  const jsResult = await esbuild.build({
    entryPoints: [path.join(SRC, 'js', 'main.js')],
    bundle: true,
    format: 'esm',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
    outdir: SRC,
    entryNames: 'assets/main-[hash]',
    splitting: true,
    chunkNames: 'assets/chunk-[hash]',
    write: false,
    metafile: true,
    plugins: [swRegisterPlugin]
  });

  let jsRelPath = null;
  const chunkRelPaths = [];
  for (const out of jsResult.outputFiles) {
    const rel = toPosix(path.relative(SRC, out.path));
    fs.mkdirSync(path.dirname(out.path), { recursive: true });
    fs.writeFileSync(out.path, out.contents);
    if (!rel.endsWith('.js')) continue;
    if (rel.startsWith('assets/main-')) jsRelPath = rel;
    else if (rel.startsWith('assets/chunk-')) chunkRelPaths.push(rel);
  }
  if (!jsRelPath) throw new Error('Không tìm thấy bundle JS đầu ra');
  chunkRelPaths.sort();
  const jsFiles = [jsRelPath, ...chunkRelPaths];
  const jsSize = fs.statSync(path.join(SRC, jsRelPath)).size;
  const chunkTotalSize = chunkRelPaths.reduce(
    (sum, rel) => sum + fs.statSync(path.join(SRC, rel)).size,
    0
  );

  // ── 3. Minify CSS -> styles-<hash>.css (root) ────────────────
  const cssSource = fs.readFileSync(path.join(SRC, 'styles.css'), 'utf8');
  const cssMin = await esbuild.transform(cssSource, {
    loader: 'css',
    minify: true,
    legalComments: 'none'
  });
  const cssHash = sha256(cssMin.code).slice(0, 10);
  const cssFileName = `styles-${cssHash}.css`;
  fs.writeFileSync(path.join(SRC, cssFileName), cssMin.code);
  const cssSize = Buffer.byteLength(cssMin.code, 'utf8');

  // ── 4. index.src.html -> rewrite hash + minify -> index.html (idempotent) ──
  const srcIndexPath = path.join(SRC, 'index.src.html');
  const indexPath = path.join(SRC, 'index.html');
  const htmlSrc = fs.readFileSync(srcIndexPath, 'utf8');

  const cssLinkRe = /(<link\b[^>]*\bhref=["'])styles(?:-[A-Za-z0-9]+)?\.css(["'])/;
  if (!cssLinkRe.test(htmlSrc)) throw new Error('index.src.html: không tìm thấy thẻ stylesheet styles*.css');

  const jsScriptRe = /<script\b[^>]*\btype=["']module["'][^>]*\bsrc=["'](?:js\/main\.js|assets\/main-[A-Za-z0-9]+\.js)["'][^>]*><\/script>/;
  if (!jsScriptRe.test(htmlSrc)) throw new Error('index.src.html: không tìm thấy thẻ module js/main.js');

  const htmlRewritten = htmlSrc
    .replace(cssLinkRe, `$1${cssFileName}$2`)
    .replace(jsScriptRe, `<script type="module" src="${jsRelPath}"></script>`);
  const htmlOut = minifyHtml(htmlRewritten);
  fs.writeFileSync(indexPath, htmlOut);

  // ── 5. buildHash từ production files (trước sw.build.js) ─────
  const vendorFiles = walkFiles(path.join(SRC, 'vendor')).map((f) => `vendor/${f}`).sort();
  const iconFiles = walkFiles(path.join(SRC, 'icons')).map((f) => `icons/${f}`).sort();
  const fontFiles = walkFiles(path.join(SRC, 'fonts')).map((f) => `fonts/${f}`).sort();

  const hashFiles = [
    'index.html',
    cssFileName,
    ...jsFiles,
    ...STATIC_FILES,
    ...vendorFiles,
    ...iconFiles,
    ...fontFiles
  ];
  const hashInput = hashFiles
    .map((rel) => `${rel}:${sha256(fs.readFileSync(path.join(SRC, rel)))}`)
    .join('\n');
  const buildHash = sha256(hashInput).slice(0, 10);

  // ── 6. Sinh sw.build.js từ template sw.js gốc ────────────────
  const swSrc = fs.readFileSync(path.join(SRC, 'sw.js'), 'utf8');

  const appShellEntries = [
    '',
    'index.html',
    cssFileName,
    ...jsFiles,
    ...STATIC_FILES,
    ...vendorFiles,
    ...iconFiles
  ];
  const fontEntries = fontFiles;

  const swOut = swSrc
    .replace(/const CACHE_NAME = '[^']*';/, `const CACHE_NAME = 'nha-may-ngoc-son-b${buildHash}';`)
    .replace(/const APP_SHELL = \[[\s\S]*?\];/, formatArray('APP_SHELL', appShellEntries))
    .replace(/const FONT_FILES = \[[\s\S]*?\];/, formatArray('FONT_FILES', fontEntries));

  if (!swOut.includes(`nha-may-ngoc-son-b${buildHash}`)) {
    throw new Error('sw.js: không thay được CACHE_NAME');
  }
  fs.writeFileSync(path.join(SRC, 'sw.build.js'), swOut);

  // ── 7. Tóm tắt ───────────────────────────────────────────────
  console.log(`[build] buildHash: ${buildHash}`);
  console.log(`[build] JS : ${jsRelPath} (${(jsSize / 1024).toFixed(1)} KB)`);
  console.log(`[build] JS chunks: ${chunkRelPaths.length} (${(chunkTotalSize / 1024).toFixed(1)} KB), tổng JS ${((jsSize + chunkTotalSize) / 1024).toFixed(1)} KB`);
  console.log(`[build] CSS: ${cssFileName} (${(cssSize / 1024).toFixed(1)} KB)`);
  console.log(`[build] SW : sw.build.js`);
  console.log(`[build] out: ${SRC}`);
}

build().catch((err) => {
  console.error('[build] LỖI:', err && err.message ? err.message : err);
  process.exit(1);
});
