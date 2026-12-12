import { createStore } from 'jotai';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/Modules/ImageEditor/editImageColor', () => ({
  editImageColor: vi.fn(() => {
    const converted = new Image();
    converted.alt = 'converted';
    return converted;
  }),
}));

import { editImageColor } from '@/Modules/ImageEditor/editImageColor';
import {
  imageAdderAtom,
  imageAtom,
  imageColorSwitcherAtom,
  imageDeleterAtom,
  imageUpdaterAtom,
  selectedIdAtom,
  selectedImageAtom,
} from '@/state/imageState';
import { createLoadedImage } from '@/test/factories';

describe('imageState', () => {
  beforeEach(() => {
    vi.mocked(editImageColor).mockClear();
  });

  describe('imageAdderAtom', () => {
    it('画像を末尾に追加すること', () => {
      const store = createStore();
      const first = createLoadedImage({ name: 'first.png' });
      const second = createLoadedImage({ name: 'second.png' });
      store.set(imageAdderAtom, first);
      store.set(imageAdderAtom, second);
      expect(store.get(imageAtom)).toEqual([first, second]);
    });
  });

  describe('imageDeleterAtom', () => {
    it('指定した id の画像だけを削除すること', () => {
      const store = createStore();
      const first = createLoadedImage();
      const second = createLoadedImage();
      store.set(imageAtom, [first, second]);
      store.set(imageDeleterAtom, first.id);
      expect(store.get(imageAtom)).toEqual([second]);
    });

    it('存在しない id を指定しても何も変わらないこと', () => {
      const store = createStore();
      const images = [createLoadedImage()];
      store.set(imageAtom, images);
      store.set(imageDeleterAtom, Symbol('unknown'));
      expect(store.get(imageAtom)).toBe(images);
    });
  });

  describe('imageUpdaterAtom', () => {
    it('指定した id の画像だけを更新すること', () => {
      const store = createStore();
      const target = createLoadedImage();
      const other = createLoadedImage();
      store.set(imageAtom, [target, other]);
      store.set(
        imageUpdaterAtom,
        { scalebarColor: 'black', scalebarBackground: true },
        target.id
      );
      const [updated, untouched] = store.get(imageAtom);
      expect(updated.scalebarColor).toBe('black');
      expect(updated.scalebarBackground).toBe(true);
      expect(untouched).toBe(other);
    });

    it('顕微鏡の種類と倍率を同時に変更できること', () => {
      const store = createStore();
      const target = createLoadedImage();
      store.set(imageAtom, [target]);
      store.set(
        imageUpdaterAtom,
        { microscopeType: 'inverted', objLens: 'x400' },
        target.id
      );
      expect(store.get(imageAtom)[0]).toMatchObject({
        microscopeType: 'inverted',
        objLens: 'x400',
      });
    });

    it('顕微鏡の種類と倍率の組み合わせが不正なら更新しないこと', () => {
      const store = createStore();
      // 倒立顕微鏡には x40 が存在しない
      const target = createLoadedImage({
        microscopeType: 'inverted',
        objLens: 'x200',
      });
      store.set(imageAtom, [target]);
      store.set(imageUpdaterAtom, { objLens: 'x40' }, target.id);
      expect(store.get(imageAtom)[0]).toBe(target);
    });

    it('存在しない id を指定しても何も変わらないこと', () => {
      const store = createStore();
      const images = [createLoadedImage()];
      store.set(imageAtom, images);
      store.set(imageUpdaterAtom, { scalebarColor: 'black' }, Symbol('unknown'));
      expect(store.get(imageAtom)).toBe(images);
    });
  });

  describe('imageColorSwitcherAtom', () => {
    it('色を切り替えると元画像から変換した画像を editedImage に入れること', () => {
      const store = createStore();
      const target = createLoadedImage({ microscopeType: 'inverted' });
      const other = createLoadedImage({ microscopeType: 'inverted' });
      store.set(imageAtom, [target, other]);
      store.set(imageColorSwitcherAtom, 'red', target.id);

      const [updated, untouched] = store.get(imageAtom);
      expect(editImageColor).toHaveBeenCalledWith(target.originImage, 'red');
      expect(updated.imageColor).toBe('red');
      expect(updated.editedImage.alt).toBe('converted');
      expect(updated.originImage).toBe(target.originImage);
      expect(untouched).toBe(other);
    });

    it('すでに同じ色のときは変換し直さないこと', () => {
      const store = createStore();
      const target = createLoadedImage({ imageColor: 'green' });
      store.set(imageAtom, [target]);
      store.set(imageColorSwitcherAtom, 'green', target.id);
      expect(editImageColor).not.toHaveBeenCalled();
      expect(store.get(imageAtom)[0]).toBe(target);
    });
  });

  describe('selectedImageAtom', () => {
    it('選択中の id に対応する画像を返すこと', () => {
      const store = createStore();
      const first = createLoadedImage();
      const second = createLoadedImage();
      store.set(imageAtom, [first, second]);
      store.set(selectedIdAtom, second.id);
      expect(store.get(selectedImageAtom)).toBe(second);
    });

    it('何も選択していないときは undefined を返すこと', () => {
      const store = createStore();
      store.set(imageAtom, [createLoadedImage()]);
      expect(store.get(selectedImageAtom)).toBeUndefined();
    });

    it('選択中の画像が削除されたら undefined を返すこと', () => {
      const store = createStore();
      const target = createLoadedImage();
      store.set(imageAtom, [target]);
      store.set(selectedIdAtom, target.id);
      store.set(imageDeleterAtom, target.id);
      expect(store.get(selectedImageAtom)).toBeUndefined();
    });
  });
});
