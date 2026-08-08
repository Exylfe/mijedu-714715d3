// Renders launch-graphic HTML templates to PNG at 2x resolution.
// All assets (Sora fonts, logo) are inlined as data URIs so there are
// zero external loads — page renders instantly and deterministically.
// Usage: node docs/launch-graphics/render.mjs
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(import.meta.dirname, 'out');

const TASKS = [
  { file: 'fb-week1-problem.html', w: 1080, h: 1080, out: 'fb-week1-problem.png' },
  { file: 'fb-week1-tease.html',   w: 1080, h: 1080, out: 'fb-week1-tease.png' },
  { file: 'tt-video1-cover.html',  w: 1080, h: 1920, out: 'tt-video1-cover.png' },
];

const dataUri = (relPath, mime) =>
  `data:${mime};base64,${fs.readFileSync(path.join(ROOT, relPath)).toString('base64')}`;

const FONT_WEIGHTS = { 400: 'normal', 600: 'normal', 700: 'normal' };

// Build a self-contained style.css with fonts inlined as data URIs.
const FONT_FACE = Object.entries(FONT_WEIGHTS)
  .map(([w]) =>
    `@font-face{font-family:'Sora';src:url(${dataUri(
      `node_modules/@fontsource/sora/files/sora-latin-${w}-normal.woff2`, 'font/woff2')}) format('woff2');font-weight:${w};font-display:swap;}`
  ).join('\n');

// Strip the original @font-face section from style.css (data URIs above replace it).
const RAW_CSS = fs.readFileSync(path.join(import.meta.dirname, 'style.css'), 'utf8');
const CSS_BODY = RAW_CSS.slice(RAW_CSS.indexOf('/* ---------- shared background'));
const STYLE_CSS = FONT_FACE + '\n' + CSS_BODY;
const LOGO_URI = dataUri('public/mijedu-logo.png', 'image/png');

fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();

for (const task of TASKS) {
  const html = fs.readFileSync(path.join(import.meta.dirname, task.file), 'utf8')
    .replace('<link rel="stylesheet" href="__ROOT__/docs/launch-graphics/style.css">',
             `<style>${STYLE_CSS}</style>`)
    .replaceAll('__ROOT__/public/mijedu-logo.png', LOGO_URI);

  const tmpHtml = path.join(OUT, task.file);
  fs.writeFileSync(tmpHtml, html);

  const page = await browser.newPage({
    viewport: { width: task.w, height: task.h },
    deviceScaleFactor: 2,
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(pathToFileURL(tmpHtml).href, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, task.out) });
  await page.close();

  console.log('rendered', task.out, errors.length ? `warnings: ${errors.join(' | ')}` : 'clean');
}

await browser.close();
console.log('done ->', OUT);
