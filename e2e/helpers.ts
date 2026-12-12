import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, type Download, type Page } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));

export const fixture = (name: string) => join(here, "fixtures", name);

/** 校正値(1 m あたりのピクセル数)。src/constant/config.ts と同じ値 */
export const DPM = {
  upright: { x40: 689812.36, x100: 1724660.68, x200: 3449528.42 },
  inverted: { x100: 2208661.13 },
} as const;

/** 長さ (µm) を画像上のピクセル数に換算する */
export const toPixels = (lengthUm: number, dpm: number) => lengthUm * dpm * 1e-6;

/** 画像ファイルを読み込み、一覧に表示されるまで待つ */
export const loadImages = async (page: Page, ...names: string[]) => {
  await page.locator('input[type="file"]').setInputFiles(names.map(fixture));
  for (const name of names) {
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
};

/** 一覧の画像をクリックして編集対象にする */
export const selectImage = async (page: Page, name: string) => {
  await page.getByText(name, { exact: true }).first().click();
  await expect(page.getByRole("button", { name: "保存", exact: true })).toBeVisible();
};

/** 設定パネルのセレクトボックス。上から順に並んでいる */
export const selects = (page: Page) => ({
  objLens: page.getByRole("combobox").nth(0),
  scalebarColor: page.getByRole("combobox").nth(1),
  fontWeight: page.getByRole("combobox").nth(2),
});

/** 設定パネルの数値入力。上から順に並んでいる */
export const inputs = (page: Page) => ({
  length: page.getByRole("spinbutton").nth(0),
  lineWidth: page.getByRole("spinbutton").nth(1),
  fontSize: page.getByRole("spinbutton").nth(2),
});

export const choose = async (
  page: Page,
  select: ReturnType<Page["getByRole"]>,
  option: string
) => {
  await select.click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(select).toHaveText(option);
};

/** 数値を入力して Enter で確定する */
export const commit = async (
  input: ReturnType<Page["getByRole"]>,
  value: string
) => {
  await input.fill(value);
  await input.press("Enter");
};

/** 「保存」ボタンを押して、ダウンロードされたファイルを受け取る */
export const saveImage = async (page: Page): Promise<Download> => {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "保存", exact: true }).click(),
  ]);
  return download;
};

export type Bar = {
  /** 線の左端の x 座標 */
  x: number;
  /** 線の上端の y 座標 */
  y: number;
  /** 線の長さ(ピクセル) */
  length: number;
  /** 線の太さ(ピクセル) */
  thickness: number;
};

export type SavedImage = {
  width: number;
  height: number;
  /** スケールバーの線。見つからなければ null */
  bar: Bar | null;
  /** 指定した座標の色 [r, g, b] */
  samples: number[][];
};

/**
 * 保存された PNG をブラウザで読み込み、スケールバーの線を探して寸法を返す。
 *
 * 文字の形はフォントに左右されるので画像全体の比較はせず、
 * 「指定した色が横に長く続いている部分」を線とみなして測る。
 */
export const inspectSavedImage = async (
  page: Page,
  download: Download,
  options: {
    barColor?: "white" | "black";
    samples?: [number, number][];
  } = {}
): Promise<SavedImage> => {
  const path = await download.path();
  const base64 = readFileSync(path).toString("base64");
  return page.evaluate(
    async ({ base64, barColor, samples }) => {
      const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0);
      const { data, width, height } = ctx.getImageData(
        0,
        0,
        bitmap.width,
        bitmap.height
      );

      const isBarColor = (i: number) =>
        barColor === "white"
          ? data[i] > 200 && data[i + 1] > 200 && data[i + 2] > 200
          : data[i] < 30 && data[i + 1] < 30 && data[i + 2] < 30;

      // 行ごとに、線の色が最も長く続く区間を求める
      const runs: { x: number; length: number }[] = [];
      for (let y = 0; y < height; y++) {
        let best = { x: 0, length: 0 };
        let start = -1;
        for (let x = 0; x <= width; x++) {
          const hit = x < width && isBarColor((y * width + x) * 4);
          if (hit && start < 0) start = x;
          if (!hit && start >= 0) {
            if (x - start > best.length) best = { x: start, length: x - start };
            start = -1;
          }
        }
        runs.push(best);
      }

      // 文字の横線より十分長いものだけを線とみなす
      const longest = Math.max(...runs.map((run) => run.length));
      let bar = null;
      if (longest >= 60) {
        const rows = runs
          .map((run, y) => ({ ...run, y }))
          .filter((run) => run.length >= longest - 2);
        bar = {
          x: Math.min(...rows.map((row) => row.x)),
          y: rows[0].y,
          length: longest,
          thickness: rows.length,
        };
      }

      return {
        width,
        height,
        bar,
        samples: samples.map(([x, y]) => {
          const i = (y * width + x) * 4;
          return [data[i], data[i + 1], data[i + 2]];
        }),
      };
    },
    {
      base64,
      barColor: options.barColor ?? "white",
      samples: options.samples ?? [],
    }
  );
};
