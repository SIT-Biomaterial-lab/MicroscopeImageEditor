import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SCALEBAR_BACKGROUND_PADDING } from '@/constant/config';
import { LoadedImage } from '@/type/imageState';
import { readFiles } from '@/util/readFile';

// jsdom は画像をデコードしないので load イベントが発火しない。
// 指定した解像度で読み込みが完了する Image に差し替える。
const stubImage = (size: { width: number; height: number }) => {
  class FakeImage {
    src = '';
    naturalWidth = size.width;
    naturalHeight = size.height;
    addEventListener(type: string, listener: () => void) {
      if (type === 'load') queueMicrotask(listener);
    }
  }
  vi.stubGlobal('Image', FakeImage);
};

const createFile = (name: string, type = 'image/png') =>
  new File(['dummy'], name, { type });

describe('readFiles', () => {
  beforeEach(() => {
    stubImage({ width: 1920, height: 1440 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('読み込んだ画像を初期設定つきで追加すること', async () => {
    const addLoadedImage = vi.fn<(image: LoadedImage) => void>();
    readFiles(addLoadedImage)([createFile('cell_x400.png')]);

    await vi.waitFor(() => expect(addLoadedImage).toHaveBeenCalledTimes(1));
    const added = addLoadedImage.mock.calls[0][0];
    expect(added).toMatchObject({
      name: 'cell_x400.png',
      imageColor: 'default',
      scalebarColor: 'white',
      scalebarBackground: false,
      scalebarBackgroundPadding: DEFAULT_SCALEBAR_BACKGROUND_PADDING,
      microscopeType: 'upright',
      objLens: 'x400',
    });
    expect(typeof added.id).toBe('symbol');
    expect(added.originImage).toBe(added.editedImage);
    expect(added.originImage.src).toMatch(/^data:image\/png;base64,/);
  });

  it('倒立顕微鏡の解像度の画像は倒立顕微鏡として追加すること', async () => {
    stubImage({ width: 1938, height: 1460 });
    const addLoadedImage = vi.fn<(image: LoadedImage) => void>();
    readFiles(addLoadedImage)([createFile('sample_x100.png')]);

    await vi.waitFor(() => expect(addLoadedImage).toHaveBeenCalledTimes(1));
    expect(addLoadedImage.mock.calls[0][0]).toMatchObject({
      microscopeType: 'inverted',
      objLens: 'x100',
    });
  });

  it('複数のファイルをそれぞれ別の id で追加すること', async () => {
    const addLoadedImage = vi.fn<(image: LoadedImage) => void>();
    readFiles(addLoadedImage)([createFile('a_x40.png'), createFile('b_x100.png')]);

    await vi.waitFor(() => expect(addLoadedImage).toHaveBeenCalledTimes(2));
    const added = addLoadedImage.mock.calls.map(([image]) => image);
    expect(added.map((image) => image.name).sort()).toEqual([
      'a_x40.png',
      'b_x100.png',
    ]);
    expect(added[0].id).not.toBe(added[1].id);
  });

  it('ファイルが空のときは何も追加しないこと', () => {
    const addLoadedImage = vi.fn();
    readFiles(addLoadedImage)([]);
    expect(addLoadedImage).not.toHaveBeenCalled();
  });

  it('読み込み結果が文字列でないときは何も追加しないこと', async () => {
    const addLoadedImage = vi.fn();
    class FakeFileReader {
      result: ArrayBuffer | null = new ArrayBuffer(1);
      onload: (() => void) | null = null;
      readAsDataURL() {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('FileReader', FakeFileReader);
    readFiles(addLoadedImage)([createFile('sample.png')]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(addLoadedImage).not.toHaveBeenCalled();
  });
});
