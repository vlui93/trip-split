// Renders icon.svg into the home-screen and favicon PNGs: node tools/mkicon.mjs
// Needs Playwright, like the browser tests (npm install --no-save playwright).
//
// Bump VERSION whenever the artwork changes, then update the filenames in
// index.html, manifest.webmanifest and sw.js. iOS caches home-screen icons by
// URL and won't refetch the same filename, even after the icon is deleted and
// re-added, so the version has to be in the name, not just the bytes.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
let pw;   // same lookup as tests/e2e/harness.mjs
try { pw = require('playwright'); }
catch { pw = require(join(process.env.PLAYWRIGHT_DIR || '/opt/node-tools/node_modules', 'playwright')); }
const { chromium } = pw;

const VERSION = 3;
const SIZES = [180, 167, 152, 120, 512, 192, 32];
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'icon.svg'), 'utf8');

// Opaque RGB PNG with no alpha channel: iOS fills transparent pixels with black.
function png(size, rgba) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0, o = 0; y < size; y++) {
    raw[o++] = 0;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      raw[o++] = rgba[i]; raw[o++] = rgba[i + 1]; raw[o++] = rgba[i + 2];
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2;   // 8-bit RGB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const browser = await chromium.launch();
const page = await browser.newPage();
const url = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
for (const size of SIZES) {
  const pixels = await page.evaluate(async ({ url, size }) => {
    const img = new Image(); img.src = url; await img.decode();
    // Draw large and scale down, so small sizes keep smooth edges and blur.
    const big = Math.max(size * 4, 720);
    const a = new OffscreenCanvas(big, big); a.getContext('2d').drawImage(img, 0, 0, big, big);
    const b = new OffscreenCanvas(size, size); const g = b.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, size, size);
    return Array.from(g.getImageData(0, 0, size, size).data);
  }, { url, size });
  const name = `icon-${size}-v${VERSION}.png`;
  const out = png(size, pixels);
  writeFileSync(join(root, name), out);
  console.log(`  ${name}  ${String(out.length).padStart(7)} bytes`);
}
await browser.close();
