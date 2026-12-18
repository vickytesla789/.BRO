import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter type 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    makePngChunk('IEND', Buffer.alloc(0))
  ]);
}

function renderIconRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = size / 512;

  const mix = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));
  const smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) / scale;
      const y = (py + 0.5) / scale;

      // Squircle SDF (box 24..488, r=112)
      const qx = Math.abs(x - 256) - (232 - 112);
      const qy = Math.abs(y - 256) - (232 - 112);
      const sdBox = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 112;
      const bgAlpha = 1 - smoothstep(-1.5 / scale, 1.5 / scale, sdBox);
      if (bgAlpha <= 0.001) continue;

      const gradT = (x + y) / 1024;
      let r = mix(11, 20, gradT);
      let g = mix(16, 28, gradT);
      let b = mix(32, 51, gradT);

      // Subtle border highlight
      const borderMask = 1 - smoothstep(0, 4.5, Math.abs(sdBox + 2.5));
      r = mix(r, 255, borderMask * 0.14);
      g = mix(g, 255, borderMask * 0.16);
      b = mix(b, 255, borderMask * 0.22);

      const dx = x - 256;
      const dy = y - 256;
      const dist = Math.hypot(dx, dy);

      // Outer orbital arc (r=154, half-width=9, gap in top-right quadrant)
      const angle = Math.atan2(dy, dx); // -PI..PI
      const inGap = angle > -0.95 && angle < -0.15;
      if (!inGap) {
        const arcMask = 1 - smoothstep(8.5, 10.5, Math.abs(dist - 154));
        if (arcMask > 0) {
          const rCol = mix(56, 99, gradT);
          const gCol = mix(189, 102, gradT);
          const bCol = mix(248, 241, gradT);
          r = mix(r, rCol, arcMask);
          g = mix(g, gCol, arcMask);
          b = mix(b, bCol, arcMask);
        }
      }

      // Inner security ring (r=108, half-width=2.5)
      const innerMask = 1 - smoothstep(2.0, 3.6, Math.abs(dist - 108));
      if (innerMask > 0) {
        r = mix(r, 56, innerMask * 0.32);
        g = mix(g, 189, innerMask * 0.32);
        b = mix(b, 248, innerMask * 0.32);
      }

      // Central .BROWSER dot (r=56) + soft glow
      const glow = Math.exp(-Math.max(0, dist - 52) * 0.035) * 0.28;
      r = mix(r, 56, glow);
      g = mix(g, 189, glow);
      b = mix(b, 248, glow);

      const dotMask = 1 - smoothstep(55, 57, dist);
      if (dotMask > 0) {
        const dSpec = Math.hypot(x - 242, y - 240) / 72;
        const dr = mix(224, 0, dSpec);
        const dg = mix(242, 122, dSpec);
        const db = mix(254, 255, dSpec);
        r = mix(r, dr, dotMask);
        g = mix(g, dg, dotMask);
        b = mix(b, db, dotMask);
      }

      // Satellite dot (378, 162, r=18)
      const satDist = Math.hypot(x - 378, y - 162);
      const satMask = 1 - smoothstep(17, 19, satDist);
      if (satMask > 0) {
        r = mix(r, 56, satMask);
        g = mix(g, 189, satMask);
        b = mix(b, 248, satMask);
      }

      const idx = (py * size + px) * 4;
      rgba[idx] = Math.round(Math.max(0, Math.min(255, r)));
      rgba[idx + 1] = Math.round(Math.max(0, Math.min(255, g)));
      rgba[idx + 2] = Math.round(Math.max(0, Math.min(255, b)));
      rgba[idx + 3] = Math.round(Math.max(0, Math.min(255, bgAlpha * 255)));
    }
  }
  return rgba;
}

function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(entries.length, 4);

  const dir = Buffer.alloc(entries.length * 16);
  let offset = 6 + dir.length;
  const blobs = [];

  entries.forEach((entry, idx) => {
    const pos = idx * 16;
    dir[pos] = entry.size >= 256 ? 0 : entry.size;
    dir[pos + 1] = entry.size >= 256 ? 0 : entry.size;
    dir[pos + 2] = 0;
    dir[pos + 3] = 0;
    dir.writeUInt16LE(1, pos + 4);
    dir.writeUInt16LE(32, pos + 6);
    dir.writeUInt32LE(entry.png.length, pos + 8);
    dir.writeUInt32LE(offset, pos + 12);
    offset += entry.png.length;
    blobs.push(entry.png);
  });

  return Buffer.concat([header, dir, ...blobs]);
}

fs.mkdirSync('build', { recursive: true });
const png512 = encodePng(512, 512, renderIconRgba(512));
fs.writeFileSync(path.join('build', 'icon.png'), png512);

const icoSizes = [256, 64, 32, 16];
const icoEntries = icoSizes.map((s) => ({
  size: s,
  png: encodePng(s, s, renderIconRgba(s))
}));
fs.writeFileSync(path.join('build', 'icon.ico'), buildIco(icoEntries));
console.log('Generated build/icon.png (512x512) and build/icon.ico (256/64/32/16)');
