// Generates build/icon.ico (a multi-size Windows icon) from the same
// flat-color square design used at runtime for the tray/window icon
// (see electron/icon.ts). electron-builder needs this file to exist on
// disk at build time to brand the installer / taskbar icon.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeSquareIconPng(size, bg, fg) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const radius = size * 0.22;
  const cx = size / 2;
  const cy = size / 2;
  const dotR = size * 0.16;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      const cornerDx = Math.max(0, radius - Math.min(x, size - 1 - x));
      const cornerDy = Math.max(0, radius - Math.min(y, size - 1 - y));
      const inCorner = cornerDx > 0 && cornerDy > 0 && cornerDx * cornerDx + cornerDy * cornerDy > radius * radius;
      if (inCorner) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }
      const dx = x - cx;
      const dy = y - cy;
      const isDot = dx * dx + dy * dy < dotR * dotR;
      const [r, g, b] = isDot ? fg : bg;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

function buildIco(sizes, bg, fg) {
  const images = sizes.map((s) => ({ size: s, png: makeSquareIconPng(s, bg, fg) }));
  const headerSize = 6 + images.length * 16;
  let offset = headerSize;
  const dir = Buffer.alloc(6);
  dir.writeUInt16LE(0, 0);
  dir.writeUInt16LE(1, 2);
  dir.writeUInt16LE(images.length, 4);

  const entries = [];
  for (const img of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(img.size >= 256 ? 0 : img.size, 0);
    entry.writeUInt8(img.size >= 256 ? 0 : img.size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(img.png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += img.png.length;
  }

  return Buffer.concat([dir, ...entries, ...images.map((i) => i.png)]);
}

const outDir = path.join(__dirname, "..", "build");
fs.mkdirSync(outDir, { recursive: true });
const ico = buildIco([16, 32, 48, 128, 256], [8, 10, 13], [255, 180, 58]);
fs.writeFileSync(path.join(outDir, "icon.ico"), ico);
console.log("wrote", path.join(outDir, "icon.ico"), ico.length, "bytes");
