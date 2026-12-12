import { act, render, screen } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Konva は canvas が必要で jsdom では動かない。
// react-konva の各部品を「渡された props を記録するだけの部品」に差し替えて、
// スケールバーの寸法や位置の計算結果を検証する。
type AnyProps = Record<string, unknown>;
const konva = vi.hoisted(() => ({
  stage: undefined as AnyProps | undefined,
  image: undefined as AnyProps | undefined,
  group: undefined as AnyProps | undefined,
  rect: undefined as AnyProps | undefined,
  text: undefined as AnyProps | undefined,
  line: undefined as AnyProps | undefined,
  groupPosition: { x: 0, y: 0 },
  groupListeners: {} as Record<string, (() => void) | undefined>,
  toDataURL: vi.fn<(config: { pixelRatio: number }) => string>(),
  containerWidth: 960,
}));

vi.mock('react-konva', async () => {
  const React = await import('react');
  type P = AnyProps & { children?: React.ReactNode };
  const Stage = React.forwardRef<unknown, P>((props, ref) => {
    konva.stage = props;
    React.useImperativeHandle(ref, () => ({ toDataURL: konva.toDataURL }));
    return <div data-testid="stage">{props.children}</div>;
  });
  const Group = React.forwardRef<unknown, P>((props, ref) => {
    konva.group = props;
    React.useImperativeHandle(ref, () => ({
      x: (value?: number) => {
        if (value !== undefined) konva.groupPosition.x = value;
        return konva.groupPosition.x;
      },
      y: (value?: number) => {
        if (value !== undefined) konva.groupPosition.y = value;
        return konva.groupPosition.y;
      },
      on: (type: string, listener: () => void) => {
        konva.groupListeners[type] = listener;
      },
      off: (type: string) => {
        konva.groupListeners[type] = undefined;
      },
    }));
    return <div data-testid="scalebar">{props.children}</div>;
  });
  const record = (key: 'image' | 'rect' | 'text' | 'line') =>
    React.forwardRef<unknown, P>((props, ref) => {
      void ref;
      konva[key] = props;
      return <div data-testid={`konva-${key}`} />;
    });
  return {
    Stage,
    Group,
    Layer: ({ children }: P) => <div>{children}</div>,
    Image: record('image'),
    Rect: record('rect'),
    Text: record('text'),
    Line: record('line'),
  };
});

vi.mock('@react-hookz/web', () => ({
  useMeasure: () => [{ width: konva.containerWidth, height: 0 }, { current: null }],
}));

import Picture from '@/components/Picture';
import {
  DEFAULT_SCALEBAR_BACKGROUND_PADDING,
  DEFAULT_SCALEBAR_STATE,
  DPM_CONFIG,
} from '@/constant/config';
import { imageAtom } from '@/state/imageState';
import { scalebarAtom, scalebarLengthAtom } from '@/state/scalebarState';
import { createLoadedImage } from '@/test/factories';
import { ExecDownloadRef } from '@/type/execDownloadRef';
import { LoadedImage } from '@/type/imageState';

const IMAGE_WIDTH = 1920;
const IMAGE_HEIGHT = 1440;
const TEXT_WIDTH = 120;

const createSizedImage = (width = IMAGE_WIDTH, height = IMAGE_HEIGHT) => {
  const image = new Image();
  Object.defineProperty(image, 'naturalWidth', { value: width });
  Object.defineProperty(image, 'naturalHeight', { value: height });
  return image;
};

const createImageItem = (overrides: Partial<LoadedImage> = {}) => {
  const originImage = createSizedImage();
  return createLoadedImage({
    originImage,
    editedImage: originImage,
    ...overrides,
  });
};

const renderPicture = (
  loadedImage: LoadedImage | undefined,
  props: { downloadable?: boolean; draggable?: boolean } = {}
) => {
  const store = createStore();
  store.set(scalebarAtom, { ...DEFAULT_SCALEBAR_STATE });
  if (loadedImage) store.set(imageAtom, [loadedImage]);
  const ref = createRef<ExecDownloadRef>();
  const view = render(
    <Provider store={store}>
      <Picture imageId={loadedImage?.id} ref={ref} {...props} />
    </Provider>
  );
  return { store, ref, ...view };
};

// 正立顕微鏡 x200 で 50um のスケールバーが画像上で何ピクセルになるか
const BAR_LENGTH_PX = 50 * DPM_CONFIG.upright.x200 * 1e-6;

describe('Picture コンポーネント', () => {
  beforeEach(() => {
    localStorage.clear();
    konva.stage = konva.image = konva.group = undefined;
    konva.rect = konva.text = konva.line = undefined;
    konva.groupPosition = { x: 0, y: 0 };
    konva.groupListeners = {};
    konva.containerWidth = 960;
    konva.toDataURL.mockReset().mockReturnValue('data:image/png;base64,stage');
    // 文字幅の計測に canvas を使うので、決まった幅を返すようにする
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      font: '',
      measureText: () => ({ width: TEXT_WIDTH }),
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.style.cursor = '';
  });

  it('画像がないときはスケールバーを描画しないこと', () => {
    renderPicture(undefined);
    expect(screen.getByTestId('stage')).toBeInTheDocument();
    expect(screen.queryByTestId('scalebar')).not.toBeInTheDocument();
  });

  it('スケールバーの長さを校正値からピクセルに換算すること', () => {
    renderPicture(createImageItem());
    expect(BAR_LENGTH_PX).toBeCloseTo(172.476, 3);
    expect(konva.line?.points).toEqual([0, 0, BAR_LENGTH_PX, 0]);
    expect(konva.text?.text).toBe('50um');
  });

  it.each([
    ['upright', 'x40', 200],
    ['upright', 'x100', 100],
    ['upright', 'x400', 20],
    ['upright', 'x500', 20],
    ['inverted', 'x100', 100],
    ['inverted', 'x200', 50],
    ['inverted', 'x400', 20],
  ] as const)(
    '%s の %s では初期の長さ %dum を校正値で換算すること',
    (microscopeType, objLens, length) => {
      renderPicture(
        createImageItem({ microscopeType, objLens } as Partial<LoadedImage>)
      );
      const dpm = (DPM_CONFIG[microscopeType] as Record<string, number>)[objLens];
      expect(konva.text?.text).toBe(`${length}um`);
      expect(konva.line?.points).toEqual([0, 0, length * dpm * 1e-6, 0]);
    }
  );

  it('スケールバーの長さの設定を変更すると描画に反映されること', () => {
    const { store } = renderPicture(createImageItem());
    act(() => {
      store.set(scalebarLengthAtom, (prev) => ({
        ...prev,
        upright: { ...prev.upright, x200: 100 },
      }));
    });
    expect(konva.text?.text).toBe('100um');
    expect(konva.line?.points).toEqual([0, 0, BAR_LENGTH_PX * 2, 0]);
  });

  it('画像の右下を基準に、設定された位置へスケールバーを置くこと', () => {
    renderPicture(createImageItem());
    const { fontSize, lineWidth, scalebarPosX, scalebarPosY } =
      DEFAULT_SCALEBAR_STATE;
    const groupWidth = Math.max(TEXT_WIDTH, BAR_LENGTH_PX);
    const groupHeight = fontSize + lineWidth;
    expect(konva.group?.width).toBeCloseTo(groupWidth);
    expect(konva.group?.height).toBe(groupHeight);
    expect(konva.group?.x).toBeCloseTo(
      IMAGE_WIDTH - (scalebarPosX + groupWidth / 2)
    );
    expect(konva.group?.y).toBeCloseTo(
      IMAGE_HEIGHT - (scalebarPosY + groupHeight / 2)
    );
    // 線と文字はグループの中央に揃える
    expect(konva.line?.x).toBeCloseTo((groupWidth - BAR_LENGTH_PX) / 2);
    expect(konva.text?.x).toBeCloseTo((groupWidth - TEXT_WIDTH) / 2);
    expect(konva.line?.y).toBe(groupHeight - lineWidth / 2);
    expect(konva.line?.strokeWidth).toBe(lineWidth);
    expect(konva.text?.fontSize).toBe(fontSize);
  });

  it('既定の位置ではみ出す長さのときは、画像の右端に収まるよう寄せること', () => {
    // 倒立顕微鏡 x100 の 100um は約 221px。中央を右端から 100px に置くと約 10px はみ出す
    const originImage = createSizedImage(1938, 1460);
    renderPicture(
      createImageItem({
        originImage,
        editedImage: originImage,
        microscopeType: 'inverted',
        objLens: 'x100',
      })
    );
    const barLength = 100 * DPM_CONFIG.inverted.x100 * 1e-6;
    expect(barLength).toBeGreaterThan(200);
    expect(konva.group?.x).toBeCloseTo(1938 - barLength);
    expect((konva.group?.x as number) + barLength).toBeLessThanOrEqual(1938);
    // 縦方向ははみ出していないので、設定どおりの位置のまま
    const groupHeight =
      DEFAULT_SCALEBAR_STATE.fontSize + DEFAULT_SCALEBAR_STATE.lineWidth;
    expect(konva.group?.y).toBeCloseTo(
      1460 - (DEFAULT_SCALEBAR_STATE.scalebarPosY + groupHeight / 2)
    );
  });

  it('保存された位置が画像の外でも、画像の内側に収めて描画すること', () => {
    const { store } = renderPicture(createImageItem());
    const groupWidth = Math.max(TEXT_WIDTH, BAR_LENGTH_PX);
    const groupHeight =
      DEFAULT_SCALEBAR_STATE.fontSize + DEFAULT_SCALEBAR_STATE.lineWidth;

    // 右下の外側
    act(() => {
      store.set(scalebarAtom, (prev) => ({
        ...prev,
        scalebarPosX: -500,
        scalebarPosY: -500,
      }));
    });
    expect(konva.group?.x).toBeCloseTo(IMAGE_WIDTH - groupWidth);
    expect(konva.group?.y).toBeCloseTo(IMAGE_HEIGHT - groupHeight);

    // 左上の外側
    act(() => {
      store.set(scalebarAtom, (prev) => ({
        ...prev,
        scalebarPosX: 5000,
        scalebarPosY: 5000,
      }));
    });
    expect(konva.group?.x).toBe(0);
    expect(konva.group?.y).toBe(0);
  });

  it('文字がスケールバーより長いときは文字の幅に合わせること', () => {
    // x500 の 20um は約 171px。文字幅をそれより大きくする
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      font: '',
      measureText: () => ({ width: 400 }),
    } as unknown as CanvasRenderingContext2D);
    renderPicture(createImageItem({ objLens: 'x500' }));
    expect(konva.group?.width).toBe(400);
    expect(konva.text?.x).toBe(0);
  });

  it('表示幅に合わせて縮小し、縦横比を保つこと', () => {
    renderPicture(createImageItem());
    expect(konva.stage?.scale).toEqual({ x: 0.5, y: 0.5 });
    expect(konva.stage?.width).toBe(960);
    expect(konva.stage?.height).toBe(720);
    expect(konva.image?.width).toBe(IMAGE_WIDTH);
    expect(konva.image?.height).toBe(IMAGE_HEIGHT);
  });

  it('白のスケールバーは白で描画し、背景は表示しないこと', () => {
    renderPicture(createImageItem());
    expect(konva.text?.fill).toBe('#ffffff');
    expect(konva.line?.stroke).toBe('#ffffff');
    expect(konva.text?.y).toBe(0);
    expect(screen.queryByTestId('konva-rect')).not.toBeInTheDocument();
  });

  it('黒のスケールバーは黒で描画すること', () => {
    renderPicture(createImageItem({ scalebarColor: 'black' }));
    expect(konva.text?.fill).toBe('#000000');
    expect(konva.line?.stroke).toBe('#000000');
  });

  it('背景を有効にすると余白つきの背景を反対の色で描画すること', () => {
    renderPicture(createImageItem({ scalebarBackground: true }));
    const padding = DEFAULT_SCALEBAR_BACKGROUND_PADDING;
    const { fontSize, lineWidth } = DEFAULT_SCALEBAR_STATE;
    const groupWidth = Math.max(TEXT_WIDTH, BAR_LENGTH_PX) + padding * 2;
    const groupHeight = fontSize + lineWidth + padding * 2;
    expect(konva.rect?.fill).toBe('#000000');
    expect(konva.rect?.width).toBeCloseTo(groupWidth);
    expect(konva.rect?.height).toBe(groupHeight);
    expect(konva.text?.y).toBe(padding);
    expect(konva.line?.y).toBe(groupHeight - lineWidth / 2 - padding);
  });

  it('黒のスケールバーの背景は白で描画すること', () => {
    renderPicture(
      createImageItem({ scalebarColor: 'black', scalebarBackground: true })
    );
    expect(konva.rect?.fill).toBe('#ffffff');
  });

  it('文字の太さの設定を反映すること', () => {
    const { store } = renderPicture(createImageItem());
    expect(konva.text?.fontStyle).toBe('normal');
    act(() => {
      store.set(scalebarAtom, (prev) => ({ ...prev, fontWeight: 'bold' }));
    });
    expect(konva.text?.fontStyle).toBe('bold');
  });

  it('正立顕微鏡では元画像を、倒立顕微鏡では色変換後の画像を表示すること', () => {
    const originImage = createSizedImage();
    const editedImage = createSizedImage();
    const upright = renderPicture(
      createImageItem({ originImage, editedImage, microscopeType: 'upright' })
    );
    expect(konva.image?.image).toBe(originImage);
    upright.unmount();

    renderPicture(
      createImageItem({ originImage, editedImage, microscopeType: 'inverted' })
    );
    expect(konva.image?.image).toBe(editedImage);
  });

  describe('保存', () => {
    it('元の解像度で書き出し、元のファイル名でダウンロードすること', () => {
      const downloads: { href: string; download: string }[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(
        function (this: HTMLAnchorElement) {
          downloads.push({ href: this.href, download: this.download });
        }
      );
      const { ref } = renderPicture(createImageItem({ name: 'cell_x200.png' }));
      act(() => ref.current?.execDownload());

      // 表示は 0.5 倍なので、2 倍の解像度で書き出す
      expect(konva.toDataURL).toHaveBeenCalledWith({ pixelRatio: 2 });
      expect(downloads).toEqual([
        { href: 'data:image/png;base64,stage', download: 'cell_x200.png' },
      ]);
      expect(document.querySelector('a[download]')).toBeNull();
    });

    it('書き出しに失敗したときは何もダウンロードしないこと', () => {
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => {});
      konva.toDataURL.mockReturnValue('');
      const { ref } = renderPicture(createImageItem());
      act(() => ref.current?.execDownload());
      expect(click).not.toHaveBeenCalled();
    });
  });

  describe('ドラッグ', () => {
    it('draggable のときだけスケールバーを動かせること', () => {
      const fixed = renderPicture(createImageItem());
      expect(konva.group?.draggable).toBe(false);
      expect(konva.groupListeners.mouseover).toBeUndefined();
      fixed.unmount();

      renderPicture(createImageItem(), { draggable: true });
      expect(konva.group?.draggable).toBe(true);
    });

    it('スケールバーに乗せている間だけカーソルを移動用に変えること', () => {
      const { unmount } = renderPicture(createImageItem(), { draggable: true });
      konva.groupListeners.mouseover?.();
      expect(document.body.style.cursor).toBe('move');
      konva.groupListeners.mouseout?.();
      expect(document.body.style.cursor).toBe('auto');
      unmount();
      expect(konva.groupListeners.mouseover).toBeUndefined();
      expect(konva.groupListeners.mouseout).toBeUndefined();
    });

    it('ドラッグ中に画像の外へ出ないよう位置を制限すること', () => {
      renderPicture(createImageItem(), { draggable: true });
      const groupWidth = Math.max(TEXT_WIDTH, BAR_LENGTH_PX);
      const groupHeight =
        DEFAULT_SCALEBAR_STATE.fontSize + DEFAULT_SCALEBAR_STATE.lineWidth;
      const dragMove = konva.group?.onDragMove as () => void;

      konva.groupPosition = { x: -50, y: -80 };
      dragMove();
      expect(konva.groupPosition).toEqual({ x: 0, y: 0 });

      konva.groupPosition = { x: 5000, y: 5000 };
      dragMove();
      expect(konva.groupPosition.x).toBeCloseTo(IMAGE_WIDTH - groupWidth);
      expect(konva.groupPosition.y).toBe(IMAGE_HEIGHT - groupHeight);

      konva.groupPosition = { x: 300, y: 400 };
      dragMove();
      expect(konva.groupPosition).toEqual({ x: 300, y: 400 });
    });

    it('ドラッグを終えた位置を設定と localStorage に保存すること', () => {
      const { store } = renderPicture(createImageItem(), { draggable: true });
      const groupWidth = Math.max(TEXT_WIDTH, BAR_LENGTH_PX);
      const groupHeight =
        DEFAULT_SCALEBAR_STATE.fontSize + DEFAULT_SCALEBAR_STATE.lineWidth;

      konva.groupPosition = { x: 300, y: 400 };
      act(() => (konva.group?.onDragEnd as () => void)());

      const expectedX = IMAGE_WIDTH - (300 + groupWidth / 2);
      const expectedY = IMAGE_HEIGHT - (400 + groupHeight / 2);
      const saved = store.get(scalebarAtom);
      expect(saved.scalebarPosX).toBeCloseTo(expectedX);
      expect(saved.scalebarPosY).toBeCloseTo(expectedY);
      // 位置以外の設定は変えない
      expect(saved.fontSize).toBe(DEFAULT_SCALEBAR_STATE.fontSize);
      expect(saved.lineWidth).toBe(DEFAULT_SCALEBAR_STATE.lineWidth);

      const stored = JSON.parse(localStorage.getItem('scalebar') ?? '{}');
      expect(stored.scalebarPosX).toBeCloseTo(expectedX);
      expect(stored.scalebarPosY).toBeCloseTo(expectedY);
      // 保存した位置で再描画しても同じ場所に表示される
      expect(konva.group?.x).toBeCloseTo(300);
      expect(konva.group?.y).toBeCloseTo(400);
    });
  });
});
