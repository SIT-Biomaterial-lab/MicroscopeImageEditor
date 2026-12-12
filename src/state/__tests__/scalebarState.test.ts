import { createStore } from 'jotai';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SCALEBAR_LENGTH,
  DEFAULT_SCALEBAR_STATE,
} from '@/constant/config';
import {
  scalebarAtom,
  scalebarLengthAtom,
  scalebarLengthUpdaterAtom,
  scalebarUpdaterAtom,
} from '@/state/scalebarState';

describe('scalebarState', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('scalebarAtom', () => {
    it('保存された値がないときは初期値を返すこと', () => {
      const store = createStore();
      expect(store.get(scalebarAtom)).toEqual(DEFAULT_SCALEBAR_STATE);
    });

    it('localStorage に保存された値を起動時に読み込むこと', async () => {
      const saved = { ...DEFAULT_SCALEBAR_STATE, fontSize: 120 };
      localStorage.setItem('scalebar', JSON.stringify(saved));
      // 保存値はモジュールの読み込み時に参照されるため、読み込み直して確認する
      vi.resetModules();
      const reloaded = await import('@/state/scalebarState');
      const store = createStore();
      expect(store.get(reloaded.scalebarAtom)).toEqual(saved);
    });
  });

  describe('scalebarUpdaterAtom', () => {
    it('指定した項目だけを更新し、localStorage に保存すること', () => {
      const store = createStore();
      store.set(scalebarAtom, { ...DEFAULT_SCALEBAR_STATE });
      store.set(scalebarUpdaterAtom, { lineWidth: 20, fontWeight: 'bold' });

      const expected = {
        ...DEFAULT_SCALEBAR_STATE,
        lineWidth: 20,
        fontWeight: 'bold',
      };
      expect(store.get(scalebarAtom)).toEqual(expected);
      expect(JSON.parse(localStorage.getItem('scalebar') ?? '{}')).toEqual(
        expected
      );
    });
  });

  describe('scalebarLengthUpdaterAtom', () => {
    it('正立顕微鏡の指定した倍率の長さだけを更新すること', () => {
      const store = createStore();
      store.set(scalebarLengthUpdaterAtom, 'upright', 'x40', 500);
      const length = store.get(scalebarLengthAtom);
      expect(length.upright.x40).toBe(500);
      expect(length.upright.x200).toBe(DEFAULT_SCALEBAR_LENGTH.upright.x200);
      expect(length.inverted).toEqual(DEFAULT_SCALEBAR_LENGTH.inverted);
    });

    it('倒立顕微鏡の指定した倍率の長さだけを更新すること', () => {
      const store = createStore();
      store.set(scalebarLengthUpdaterAtom, 'inverted', 'x400', 10);
      const length = store.get(scalebarLengthAtom);
      expect(length.inverted.x400).toBe(10);
      expect(length.upright).toEqual(DEFAULT_SCALEBAR_LENGTH.upright);
    });

    it('倒立顕微鏡に存在しない倍率を指定しても何も変わらないこと', () => {
      const store = createStore();
      store.set(scalebarLengthUpdaterAtom, 'inverted', 'x40', 999);
      expect(store.get(scalebarLengthAtom)).toEqual(DEFAULT_SCALEBAR_LENGTH);
    });

    it('初期値の定数を書き換えないこと', () => {
      const before = structuredClone(DEFAULT_SCALEBAR_LENGTH);
      const store = createStore();
      store.set(scalebarLengthUpdaterAtom, 'upright', 'x200', 1);
      store.set(scalebarLengthUpdaterAtom, 'inverted', 'x200', 1);
      expect(DEFAULT_SCALEBAR_LENGTH).toEqual(before);
    });
  });
});
