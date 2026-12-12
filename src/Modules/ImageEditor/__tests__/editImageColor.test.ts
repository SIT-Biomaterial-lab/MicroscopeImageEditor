import { afterEach, describe, expect, it, vi } from 'vitest';
import { editImageColor } from '@/Modules/ImageEditor';
import { ColorOption } from '@/type/color';

// jsdom は canvas を実装していないため、2D コンテキストを差し替えて
// 「どんなピクセルが書き込まれたか」を検証する。
const setupCanvas = (pixels: number[]) => {
  const written: { data?: Uint8ClampedArray } = {};
  const ctx = {
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: Uint8ClampedArray.from(pixels) })),
    createImageData: vi.fn(() => ({
      data: new Uint8ClampedArray(pixels.length),
    })),
    putImageData: vi.fn((imageData: { data: Uint8ClampedArray }) => {
      written.data = imageData.data;
    }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
    'data:image/png;base64,converted'
  );
  return { ctx, written };
};

const createImage = (width = 1, height = 1) => {
  const image = new Image();
  Object.defineProperty(image, 'naturalWidth', { value: width });
  Object.defineProperty(image, 'naturalHeight', { value: height });
  return image;
};

describe('editImageColor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('default のときは元の画像をそのまま返すこと', () => {
    const image = createImage();
    expect(editImageColor(image, 'default')).toBe(image);
  });

  it('2D コンテキストが取得できないときは元の画像を返すこと', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const image = createImage();
    expect(editImageColor(image, 'red')).toBe(image);
  });

  it('データ URL が取得できないときは元の画像を返すこと', () => {
    setupCanvas([255, 255, 255, 255]);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('');
    const image = createImage();
    expect(editImageColor(image, 'red')).toBe(image);
  });

  // 白 (255, 255, 255) の輝度は 255 なので、各色のチャンネルだけが 255 になる
  const cases: [ColorOption, number[]][] = [
    ['red', [255, 0, 0]],
    ['green', [0, 255, 0]],
    ['blue', [0, 0, 255]],
    ['yellow', [255, 255, 0]],
    ['cyan', [0, 255, 255]],
    ['magenta', [255, 0, 255]],
  ];
  it.each(cases)('%s のとき対応するチャンネルにだけ輝度が入ること', (color, rgb) => {
    const { written } = setupCanvas([255, 255, 255, 255]);
    editImageColor(createImage(), color);
    expect(Array.from(written.data ?? [])).toEqual([...rgb, 255]);
  });

  it('輝度を Rec.709 の係数で計算すること', () => {
    // 純粋な赤・緑・青の 3 ピクセル
    const { written } = setupCanvas([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255,
    ]);
    editImageColor(createImage(3, 1), 'red');
    const data = Array.from(written.data ?? []);
    // Uint8ClampedArray は四捨五入して格納する
    expect(data[0]).toBe(Math.round(255 * 0.2126));
    expect(data[4]).toBe(Math.round(255 * 0.7152));
    expect(data[8]).toBe(Math.round(255 * 0.0722));
  });

  it('アルファ値を変更しないこと', () => {
    const { written } = setupCanvas([10, 20, 30, 128, 40, 50, 60, 0]);
    editImageColor(createImage(2, 1), 'green');
    const data = Array.from(written.data ?? []);
    expect(data[3]).toBe(128);
    expect(data[7]).toBe(0);
  });

  it('画像と同じ大きさの canvas に描画し、変換後の新しい画像を返すこと', () => {
    const { ctx } = setupCanvas([255, 255, 255, 255]);
    const image = createImage(640, 480);
    const result = editImageColor(image, 'cyan');
    expect(ctx.drawImage).toHaveBeenCalledWith(image, 0, 0);
    expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, 640, 480);
    expect(ctx.createImageData).toHaveBeenCalledWith(640, 480);
    expect(result).not.toBe(image);
    expect(result.src).toBe('data:image/png;base64,converted');
  });
});
