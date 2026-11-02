import zlib from "node:zlib";

// Self-contained PNG encoder for a flat-color square icon so the app ships
// without a binary asset checked in. Used for the tray icon / window icon.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** Renders a rounded-square flat icon (background + centered lighter dot) as PNG bytes. */
export function makeSquareIconPng(size: number, bg: [number, number, number], fg: [number, number, number]): Buffer {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const radius = size * 0.22;
  const cx = size / 2;
  const cy = size / 2;
  const dotR = size * 0.16;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0; // filter type: none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      // rounded-rect corner cutoff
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

export function hubIconPng(size = 64): Buffer {
  return makeSquareIconPng(size, [8, 10, 13], [255, 180, 58]);
}
