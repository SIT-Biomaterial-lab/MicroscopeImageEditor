// E2E テスト用の画像を生成するスクリプト。
// 生成した PNG はリポジトリに含めているので、通常は実行する必要はない。
// 画像を作り直すとき: node e2e/fixtures/generate.mjs
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

/** 単色の背景に、少し明るい円を 1 つ描いた PNG を作る */
const createPng = (width, height, background, circle) => {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  const cx = width * 0.4;
  const cy = height * 0.4;
  const r = height * 0.2;
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    raw[row] = 0; // フィルターなし
    for (let x = 0; x < width; x++) {
      const inside = (x - cx) ** 2 + (y - cy) ** 2 <= r ** 2;
      const [red, green, blue] = inside ? circle : background;
      const i = row + 1 + x * 3;
      raw[i] = red;
      raw[i + 1] = green;
      raw[i + 2] = blue;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // ビット深度
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

// 正立顕微鏡を想定した画像(1920 × 1440)。ファイル名から倍率 x200 と推定される
writeFileSync(
  join(here, "upright_x200.png"),
  createPng(1920, 1440, [60, 70, 90], [120, 140, 110])
);
// 倒立顕微鏡を想定したグレースケール画像(1938 × 1460)。倍率 x100 と推定される
writeFileSync(
  join(here, "inverted_x100.png"),
  createPng(1938, 1460, [40, 40, 40], [200, 200, 200])
);
// ファイル名に倍率が含まれない画像
writeFileSync(
  join(here, "no_magnification.png"),
  createPng(1920, 1440, [60, 70, 90], [120, 140, 110])
);
