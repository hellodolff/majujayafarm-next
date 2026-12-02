import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function png(size, pixelFn) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixelFn(x, y, size);
      const o = y * (stride + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const GREEN = [22, 163, 74, 255];
const WHITE = [255, 255, 255, 255];
const TRANSPARENT = [0, 0, 0, 0];

function inRoundedRect(x, y, size, pad, radius) {
  const left = pad, top = pad, right = size - pad, bottom = size - pad;
  if (x < left || x >= right || y < top || y >= bottom) return false;
  const r = radius;
  // corners
  const cx = x < left + r ? left + r : x >= right - r ? right - r - 1 : x;
  const cy = y < top + r ? top + r : y >= bottom - r ? bottom - r - 1 : y;
  const dx = x - cx, dy = y - cy;
  if ((x < left + r || x >= right - r) && (y < top + r || y >= bottom - r)) {
    return dx * dx + dy * dy <= r * r;
  }
  return true;
}

// Simple leaf mark: two overlapping ellipses forming a stylized leaf inside the badge.
function inLeaf(x, y, size, pad) {
  const cx = size / 2;
  const cy = size / 2;
  const w = (size - 2 * pad) * 0.32;
  const h = (size - 2 * pad) * 0.46;
  // rotate ~45 degrees
  const dx = (x - cx) / Math.SQRT2 + (y - cy) / Math.SQRT2;
  const dy = -(x - cx) / Math.SQRT2 + (y - cy) / Math.SQRT2;
  const leaf = (dx * dx) / (w * w) + (dy * dy) / (h * h) <= 1;
  // stem/vein notch: remove small triangle at base
  const stem = Math.abs(dx + dy) < size * 0.02 && dy > 0;
  return leaf && !stem;
}

function makeIcon(size, { maskable }) {
  const pad = maskable ? Math.round(size * 0.18) : 0; // maskable safe zone
  const badgePad = Math.round(size * 0.06);
  const radius = Math.round(size * 0.22);
  return png(size, (x, y) => {
    // rounded square badge
    if (!inRoundedRect(x, y, size, maskable ? 0 : badgePad, radius)) return TRANSPARENT;
    // background
    const inside = x >= pad && x < size - pad && y >= pad && y < size - pad;
    if (!inside) return maskable ? GREEN : TRANSPARENT;
    if (inLeaf(x, y, size, pad + Math.round(size * 0.14))) return WHITE;
    return GREEN;
  });
}

function out(rel, buf) {
  const file = resolve(process.cwd(), rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, buf);
  console.log("wrote", rel, buf.length, "bytes");
}

const iconsDir = "public/icons";
mkdirSync(resolve(process.cwd(), iconsDir), { recursive: true });

out(`${iconsDir}/icon-192.png`, makeIcon(192, { maskable: false }));
out(`${iconsDir}/icon-512.png`, makeIcon(512, { maskable: false }));
out(`${iconsDir}/icon-192-maskable.png`, makeIcon(192, { maskable: true }));
out(`${iconsDir}/icon-512-maskable.png`, makeIcon(512, { maskable: true }));
out(`public/apple-touch-icon.png`, makeIcon(180, { maskable: false }));
out(`public/icon.png`, makeIcon(512, { maskable: false }));

// minimal SVG favicon
writeFileSync(
  resolve(process.cwd(), "public/icons/icon.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#16a34a"/><path d="M256 362c-30-60-110-96-150-60 10-50 50-110 150-140 100 30 140 90 150 140-40-36-120 0-150 60z" fill="#fff"/></svg>`,
);
console.log("wrote public/icons/icon.svg");
