import { fireEvent, render, screen } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/Modules/ImageEditor/editImageColor', () => ({
  editImageColor: vi.fn(() => new Image()),
}));

import ColorSelector from '@/components/ColorSelector';
import { editImageColor } from '@/Modules/ImageEditor/editImageColor';
import { imageAtom, selectedIdAtom } from '@/state/imageState';
import { createLoadedImage } from '@/test/factories';
import { COLOR_OPTIONS } from '@/type/color';
import { LoadedImage } from '@/type/imageState';

const setup = (image?: LoadedImage) => {
  const store = createStore();
  if (image) {
    store.set(imageAtom, [image]);
    store.set(selectedIdAtom, image.id);
  }
  render(
    <Provider store={store}>
      <ColorSelector />
    </Provider>
  );
  const buttons = screen.getAllByRole('button');
  const button = (color: (typeof COLOR_OPTIONS)[number]) =>
    buttons[COLOR_OPTIONS.indexOf(color)];
  return { store, buttons, button };
};

const SELECTED = 'border-slate-700';
const DISABLED = 'cursor-not-allowed';

describe('ColorSelector コンポーネント', () => {
  beforeEach(() => {
    vi.mocked(editImageColor).mockClear();
  });

  it('選べる色の数だけボタンを表示すること', () => {
    const { buttons } = setup();
    expect(buttons).toHaveLength(COLOR_OPTIONS.length);
  });

  it('画像を選択していないときは押しても何も起きないこと', () => {
    const { store, button, buttons } = setup();
    fireEvent.click(button('red'));
    expect(editImageColor).not.toHaveBeenCalled();
    expect(store.get(imageAtom)).toEqual([]);
    buttons.forEach((b) => {
      expect(b).toHaveClass(DISABLED);
      expect(b).not.toHaveClass(SELECTED);
    });
  });

  it('正立顕微鏡の画像では色を変更できず、default が選択された表示になること', () => {
    const image = createLoadedImage({ microscopeType: 'upright' });
    const { store, button, buttons } = setup(image);

    fireEvent.click(button('red'));
    expect(editImageColor).not.toHaveBeenCalled();
    expect(store.get(imageAtom)[0]).toBe(image);

    expect(button('default')).toHaveClass(SELECTED);
    expect(button('red')).not.toHaveClass(SELECTED);
    buttons.forEach((b) => expect(b).toHaveClass(DISABLED));
  });

  it('倒立顕微鏡の画像では押した色に切り替わること', () => {
    const image = createLoadedImage({
      microscopeType: 'inverted',
      objLens: 'x200',
    });
    const { store, button, buttons } = setup(image);
    expect(button('default')).toHaveClass(SELECTED);
    buttons.forEach((b) => expect(b).not.toHaveClass(DISABLED));

    fireEvent.click(button('magenta'));

    expect(editImageColor).toHaveBeenCalledWith(image.originImage, 'magenta');
    expect(store.get(imageAtom)[0].imageColor).toBe('magenta');
    expect(button('magenta')).toHaveClass(SELECTED);
    expect(button('default')).not.toHaveClass(SELECTED);
  });

  it('倒立顕微鏡の画像で default に戻せること', () => {
    const image = createLoadedImage({
      microscopeType: 'inverted',
      objLens: 'x200',
      imageColor: 'green',
    });
    const { store, button } = setup(image);
    expect(button('green')).toHaveClass(SELECTED);

    fireEvent.click(button('default'));
    expect(store.get(imageAtom)[0].imageColor).toBe('default');
    expect(button('default')).toHaveClass(SELECTED);
  });
});
