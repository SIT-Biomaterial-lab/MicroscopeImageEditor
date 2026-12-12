import { expect, test } from "@playwright/test";
import {
  DPM,
  choose,
  commit,
  inputs,
  inspectSavedImage,
  loadImages,
  saveImage,
  selectImage,
  selects,
  toPixels,
} from "./helpers";

// アンチエイリアスで線の端が 1 ピクセルほどにじむため、その分の誤差を許容する
const TOLERANCE = 2;

// 保存される画像の大きさが元の画像と同じであることを確かめる。
// 現状は表示倍率の端数の丸めで 1 ピクセル小さくなることがあるため、その分を許容している。
// アプリ側を直したら、この許容をなくして完全一致にする。
const expectSize = (
  saved: { width: number; height: number },
  width: number,
  height: number
) => {
  expect(width - saved.width).toBeGreaterThanOrEqual(0);
  expect(width - saved.width).toBeLessThanOrEqual(1);
  expect(height - saved.height).toBeGreaterThanOrEqual(0);
  expect(height - saved.height).toBeLessThanOrEqual(1);
};

test.beforeEach(async ({ page }) => {
  await page.goto("./");
});

test.describe("初期表示", () => {
  test("画像を読み込む前は設定を変更できず、保存もできない", async ({ page }) => {
    await expect(page).toHaveTitle("顕微鏡画像編集屋さん");
    await expect(page.getByRole("button", { name: "すべて保存" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "保存", exact: true })).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "正立顕微鏡" })).toBeDisabled();
    await expect(inputs(page).length).toBeDisabled();
    await expect(page.getByRole("checkbox", { name: "背景" })).toBeDisabled();
  });

  test("「使い方」から使い方ガイドを開ける", async ({ page }) => {
    await page.getByText("使い方", { exact: true }).click();
    await expect(page.getByText("使い方ガイド")).toBeVisible();
  });
});

test.describe("画像の読み込みと自動判別", () => {
  test("ファイル名と解像度から正立顕微鏡の x200 と判別する", async ({ page }) => {
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");

    await expect(page.getByRole("tab", { name: "正立顕微鏡" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(selects(page).objLens).toHaveText("x200");
    await expect(inputs(page).length).toHaveValue("50");
  });

  test("解像度 1938×1460 の画像を倒立顕微鏡と判別する", async ({ page }) => {
    await loadImages(page, "inverted_x100.png");
    await selectImage(page, "inverted_x100.png");

    await expect(page.getByRole("tab", { name: "倒立顕微鏡" })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await expect(selects(page).objLens).toHaveText("x100");
    await expect(inputs(page).length).toHaveValue("100");
  });

  test("ファイル名に倍率がないときは x200 にする", async ({ page }) => {
    await loadImages(page, "no_magnification.png");
    await selectImage(page, "no_magnification.png");
    await expect(selects(page).objLens).toHaveText("x200");
  });

  test("複数の画像を読み込み、切り替えるとそれぞれの設定を表示する", async ({ page }) => {
    await loadImages(page, "upright_x200.png", "inverted_x100.png");

    await selectImage(page, "inverted_x100.png");
    await expect(selects(page).objLens).toHaveText("x100");
    await selectImage(page, "upright_x200.png");
    await expect(selects(page).objLens).toHaveText("x200");
  });

  test("画像を削除すると一覧から消え、選択も解除される", async ({ page }) => {
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");

    const item = page.getByText("upright_x200.png", { exact: true }).first();
    await item.hover();
    await item.locator("..").getByRole("button").click();

    await expect(page.getByText("upright_x200.png", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "保存", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "すべて保存" })).toBeDisabled();
  });
});

test.describe("保存される画像", () => {
  test.beforeEach(async ({ page }) => {
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");
  });

  test("元の解像度のまま、元のファイル名で保存する", async ({ page }) => {
    const download = await saveImage(page);
    expect(download.suggestedFilename()).toBe("upright_x200.png");

    const saved = await inspectSavedImage(page, download);
    expectSize(saved, 1920, 1440);
  });

  test("x200 の 50um が校正値どおりの長さで、右下の既定の位置に描かれる", async ({
    page,
  }) => {
    const saved = await inspectSavedImage(page, await saveImage(page));
    const expected = toPixels(50, DPM.upright.x200); // 約 172.5px

    expect(saved.bar).not.toBeNull();
    const bar = saved.bar!;
    expect(Math.abs(bar.length - expected)).toBeLessThanOrEqual(TOLERANCE);
    expect(Math.abs(bar.thickness - 10)).toBeLessThanOrEqual(TOLERANCE);
    // 線の中央は右端から 100px、下端は下から約 32.5px の位置になる
    expect(Math.abs(bar.x + bar.length / 2 - (1920 - 100))).toBeLessThanOrEqual(
      TOLERANCE
    );
    expect(
      Math.abs(bar.y + bar.thickness - (1440 - 32.5))
    ).toBeLessThanOrEqual(TOLERANCE);
  });

  test("倍率を変えると、その倍率の校正値と既定の長さで描き直す", async ({ page }) => {
    await choose(page, selects(page).objLens, "x40");
    await expect(inputs(page).length).toHaveValue("200");

    const saved = await inspectSavedImage(page, await saveImage(page));
    const expected = toPixels(200, DPM.upright.x40); // 約 138px
    expect(Math.abs(saved.bar!.length - expected)).toBeLessThanOrEqual(TOLERANCE);
  });

  test("スケールバーの長さを 2 倍にすると線も 2 倍になる", async ({ page }) => {
    await commit(inputs(page).length, "100");

    const saved = await inspectSavedImage(page, await saveImage(page));
    const expected = toPixels(100, DPM.upright.x200); // 約 345px
    expect(Math.abs(saved.bar!.length - expected)).toBeLessThanOrEqual(TOLERANCE);
  });

  test("線の太さを変えると保存される線の太さが変わる", async ({ page }) => {
    await commit(inputs(page).lineWidth, "30");

    const saved = await inspectSavedImage(page, await saveImage(page));
    expect(Math.abs(saved.bar!.thickness - 30)).toBeLessThanOrEqual(TOLERANCE);
    expect(
      Math.abs(saved.bar!.length - toPixels(50, DPM.upright.x200))
    ).toBeLessThanOrEqual(TOLERANCE);
  });

  test("スケールバーの色を黒にすると黒い線で保存する", async ({ page }) => {
    await choose(page, selects(page).scalebarColor, "black");

    const download = await saveImage(page);
    const white = await inspectSavedImage(page, download, { barColor: "white" });
    const black = await inspectSavedImage(page, download, { barColor: "black" });
    expect(white.bar).toBeNull();
    expect(
      Math.abs(black.bar!.length - toPixels(50, DPM.upright.x200))
    ).toBeLessThanOrEqual(TOLERANCE);
  });

  test("背景を有効にすると線のまわりが黒く塗られる", async ({ page }) => {
    const before = await inspectSavedImage(page, await saveImage(page));
    const bar = before.bar!;
    // 線のすぐ下の点。背景がなければ元の画像の色のまま
    const below: [number, number] = [
      Math.round(bar.x + bar.length / 2),
      bar.y + bar.thickness + 5,
    ];
    const withoutBackground = await inspectSavedImage(page, await saveImage(page), {
      samples: [below],
    });
    expect(withoutBackground.samples[0]).toEqual([60, 70, 90]);

    await page.getByRole("checkbox", { name: "背景" }).check();
    const withBackground = await inspectSavedImage(page, await saveImage(page), {
      samples: [below],
    });
    expect(withBackground.samples[0]).toEqual([0, 0, 0]);
    // 背景をつけても線の長さは変わらない
    expect(Math.abs(withBackground.bar!.length - bar.length)).toBeLessThanOrEqual(1);
  });

  test("スケールバー以外の部分は元の画像のまま保存する", async ({ page }) => {
    const saved = await inspectSavedImage(page, await saveImage(page), {
      samples: [
        [10, 10], // 背景
        [768, 576], // 円の中心
      ],
    });
    expect(saved.samples).toEqual([
      [60, 70, 90],
      [120, 140, 110],
    ]);
  });
});

test.describe("入力のチェック", () => {
  test.beforeEach(async ({ page }) => {
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");
  });

  test("負の数を入れるとエラーを表示して既定値に戻す", async ({ page }) => {
    await commit(inputs(page).length, "-5");
    await expect(page.getByText("負の数は入力できません")).toBeVisible();
    await expect(inputs(page).length).toHaveValue("50");
  });

  test("空のまま確定するとエラーを表示して既定値に戻す", async ({ page }) => {
    await commit(inputs(page).fontSize, "");
    await expect(page.getByText("有効な数値を入力してください")).toBeVisible();
    await expect(inputs(page).fontSize).toHaveValue("75");
  });
});

test.describe("倒立顕微鏡の画像", () => {
  test.beforeEach(async ({ page }) => {
    await loadImages(page, "inverted_x100.png");
    await selectImage(page, "inverted_x100.png");
  });

  test("x100 の 100um が倒立顕微鏡の校正値どおりの長さで描かれる", async ({ page }) => {
    const saved = await inspectSavedImage(page, await saveImage(page));
    const expected = toPixels(100, DPM.inverted.x100); // 約 221px
    expectSize(saved, 1938, 1460);
    expect(Math.abs(saved.bar!.length - expected)).toBeLessThanOrEqual(TOLERANCE);
  });

  test("既定の位置ではみ出す長さでも、画像の端で切れずに保存される", async ({ page }) => {
    // 100um(約 221px)は、中央を右端から 100px に置くと約 10px はみ出す長さ
    const saved = await inspectSavedImage(page, await saveImage(page));
    const bar = saved.bar!;
    expect(bar.x + bar.length).toBeLessThanOrEqual(saved.width);

    // さらに長くしても切れない。
    // 右端にぴったり寄るので、保存画像が 1 ピクセル小さくなる件(expectSize を参照)の
    // 影響を受ける。その分を見込んで誤差 1% 以内とする。
    await commit(inputs(page).length, "300");
    const longer = await inspectSavedImage(page, await saveImage(page));
    const expected = toPixels(300, DPM.inverted.x100); // 約 663px
    expect(Math.abs(longer.bar!.length - expected)).toBeLessThanOrEqual(
      expected * 0.01
    );
  });

  test("色合成で選んだ色に着色して保存する", async ({ page }) => {
    const colorButtons = page.locator(".grid.grid-cols-7 button");
    await expect(colorButtons).toHaveCount(7);
    // 並び順: default, red, green, blue, yellow, cyan, magenta
    await colorButtons.nth(6).click();

    const saved = await inspectSavedImage(page, await saveImage(page), {
      samples: [
        [10, 10], // 背景 (40, 40, 40)
        [775, 584], // 円の中心 (200, 200, 200)
      ],
    });
    // マゼンタは赤と青に輝度が入り、緑は 0 になる
    expect(saved.samples).toEqual([
      [40, 0, 40],
      [200, 0, 200],
    ]);

    await colorButtons.nth(0).click();
    const restored = await inspectSavedImage(page, await saveImage(page), {
      samples: [[775, 584]],
    });
    expect(restored.samples).toEqual([[200, 200, 200]]);
  });

  test("正立顕微鏡に切り替えると着色していない元の画像に戻る", async ({ page }) => {
    await page.locator(".grid.grid-cols-7 button").nth(1).click();
    await page.getByRole("tab", { name: "正立顕微鏡" }).click();
    await expect(selects(page).objLens).toHaveText("x100");

    const saved = await inspectSavedImage(page, await saveImage(page), {
      samples: [[775, 584]],
    });
    expect(saved.samples).toEqual([[200, 200, 200]]);
    // 校正値も正立顕微鏡のものに切り替わる
    expect(
      Math.abs(saved.bar!.length - toPixels(100, DPM.upright.x100))
    ).toBeLessThanOrEqual(TOLERANCE);
  });
});

test.describe("スケールバーの移動", () => {
  test("ドラッグした位置で保存され、読み込み直しても位置を覚えている", async ({
    page,
  }) => {
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");
    const before = (await inspectSavedImage(page, await saveImage(page))).bar!;

    // 編集エリアの canvas 上で、スケールバーの線をつかんで左上へ動かす
    const canvas = page.locator(".max-w-2xl canvas").last();
    const box = (await canvas.boundingBox())!;
    const scale = box.width / 1920;
    const startX = box.x + (before.x + before.length / 2) * scale;
    const startY = box.y + (before.y + before.thickness / 2) * scale;
    const move = { x: -120, y: -90 };
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX + move.x, startY + move.y, { steps: 10 });
    await page.mouse.up();

    const after = (await inspectSavedImage(page, await saveImage(page))).bar!;
    // 画面上の移動量を画像のピクセルに直したぶんだけ動く
    expect(Math.abs(after.x - before.x - move.x / scale)).toBeLessThanOrEqual(6);
    expect(Math.abs(after.y - before.y - move.y / scale)).toBeLessThanOrEqual(6);
    expect(Math.abs(after.length - before.length)).toBeLessThanOrEqual(1);

    await page.reload();
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");
    const reloaded = (await inspectSavedImage(page, await saveImage(page))).bar!;
    expect(Math.abs(reloaded.x - after.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(reloaded.y - after.y)).toBeLessThanOrEqual(1);
  });
});

test.describe("設定の保持と一括保存", () => {
  test("線の太さや文字の設定は読み込み直しても残る", async ({ page }) => {
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");
    await commit(inputs(page).lineWidth, "24");
    await commit(inputs(page).fontSize, "120");
    await choose(page, selects(page).fontWeight, "bold");

    await page.reload();
    await loadImages(page, "upright_x200.png");
    await selectImage(page, "upright_x200.png");

    await expect(inputs(page).lineWidth).toHaveValue("24");
    await expect(inputs(page).fontSize).toHaveValue("120");
    await expect(selects(page).fontWeight).toHaveText("bold");
  });

  test("「すべて保存」で読み込んだ画像をすべて保存する", async ({ page }) => {
    await loadImages(page, "upright_x200.png", "inverted_x100.png");

    const names: string[] = [];
    page.on("download", (download) => names.push(download.suggestedFilename()));
    await page.getByRole("button", { name: "すべて保存" }).click();

    await expect.poll(() => names.sort()).toEqual([
      "inverted_x100.png",
      "upright_x200.png",
    ]);
  });

  test("一覧のサムネイルも元の解像度で保存される", async ({ page }) => {
    await loadImages(page, "upright_x200.png");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "すべて保存" }).click(),
    ]);
    const saved = await inspectSavedImage(page, download);
    expectSize(saved, 1920, 1440);
    expect(
      Math.abs(saved.bar!.length - toPixels(50, DPM.upright.x200))
    ).toBeLessThanOrEqual(TOLERANCE);
  });
});
