import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider, createStore } from 'jotai';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}));

import { toast } from 'sonner';
import SettingPanel from '@/components/SettingPanel';
import {
  DEFAULT_SCALEBAR_LENGTH,
  DEFAULT_SCALEBAR_STATE,
} from '@/constant/config';
import { imageAtom, selectedIdAtom } from '@/state/imageState';
import { scalebarAtom, scalebarLengthAtom } from '@/state/scalebarState';
import { createLoadedImage } from '@/test/factories';
import { LoadedImage } from '@/type/imageState';

const setup = (image?: LoadedImage) => {
  const store = createStore();
  store.set(scalebarAtom, { ...DEFAULT_SCALEBAR_STATE });
  if (image) {
    store.set(imageAtom, [image]);
    store.set(selectedIdAtom, image.id);
  }
  render(
    <Provider store={store}>
      <SettingPanel />
    </Provider>
  );
  const user = userEvent.setup();
  // 上から順に: 倍率、スケールバーの色、文字の太さ
  const selects = () => screen.getAllByRole('combobox');
  // 上から順に: スケールバーの長さ、スケールバーの太さ、文字の大きさ
  const inputs = () => screen.getAllByRole('spinbutton') as HTMLInputElement[];
  const choose = async (select: HTMLElement, option: string) => {
    await user.click(select);
    await user.click(
      within(screen.getByRole('listbox')).getByRole('option', { name: option })
    );
  };
  const commit = (input: HTMLInputElement, value: string) => {
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  };
  const currentImage = () => store.get(imageAtom)[0];
  return { store, user, selects, inputs, choose, commit, currentImage };
};

describe('SettingPanel コンポーネント', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(toast.error).mockClear();
  });

  describe('画像を選択していないとき', () => {
    it('すべての設定項目が無効になっていること', () => {
      const { selects, inputs } = setup();
      expect(screen.getByRole('tab', { name: '正立顕微鏡' })).toBeDisabled();
      expect(screen.getByRole('tab', { name: '倒立顕微鏡' })).toBeDisabled();
      selects().forEach((select) => expect(select).toBeDisabled());
      inputs().forEach((input) => expect(input).toBeDisabled());
      expect(screen.getByRole('checkbox', { name: '背景' })).toBeDisabled();
    });

    it('既定の設定値を表示すること', () => {
      const { inputs } = setup();
      const [length, lineWidth, fontSize] = inputs();
      expect(length.value).toBe(String(DEFAULT_SCALEBAR_LENGTH.upright.x200));
      expect(lineWidth.value).toBe(String(DEFAULT_SCALEBAR_STATE.lineWidth));
      expect(fontSize.value).toBe(String(DEFAULT_SCALEBAR_STATE.fontSize));
    });
  });

  describe('顕微鏡の種類と倍率', () => {
    it('選択した画像の顕微鏡の種類と倍率を表示すること', () => {
      const { selects } = setup(
        createLoadedImage({ microscopeType: 'inverted', objLens: 'x400' })
      );
      expect(screen.getByRole('tab', { name: '倒立顕微鏡' })).toHaveAttribute(
        'aria-selected',
        'true'
      );
      expect(selects()[0]).toHaveTextContent('x400');
    });

    it('倍率を変更すると画像の設定とスケールバーの長さの表示が変わること', async () => {
      const { selects, inputs, choose, currentImage } = setup(
        createLoadedImage({ objLens: 'x200' })
      );
      await choose(selects()[0], 'x40');
      expect(currentImage().objLens).toBe('x40');
      expect(inputs()[0].value).toBe(String(DEFAULT_SCALEBAR_LENGTH.upright.x40));
    });

    it('正立顕微鏡では 5 種類、倒立顕微鏡では 3 種類の倍率を選べること', async () => {
      const upright = setup(createLoadedImage());
      await upright.user.click(upright.selects()[0]);
      expect(
        within(screen.getByRole('listbox'))
          .getAllByRole('option')
          .map((option) => option.textContent)
      ).toEqual(['x40', 'x100', 'x200', 'x400', 'x500']);
    });

    it('倒立顕微鏡では x100, x200, x400 だけを選べること', async () => {
      const { user, selects } = setup(
        createLoadedImage({ microscopeType: 'inverted', objLens: 'x200' })
      );
      await user.click(selects()[0]);
      expect(
        within(screen.getByRole('listbox'))
          .getAllByRole('option')
          .map((option) => option.textContent)
      ).toEqual(['x100', 'x200', 'x400']);
    });

    it('倒立顕微鏡に切り替えても、共通の倍率はそのまま引き継ぐこと', async () => {
      const { user, currentImage } = setup(createLoadedImage({ objLens: 'x400' }));
      await user.click(screen.getByRole('tab', { name: '倒立顕微鏡' }));
      expect(currentImage()).toMatchObject({
        microscopeType: 'inverted',
        objLens: 'x400',
      });
    });

    it('倒立顕微鏡にない倍率のまま切り替えると x200 になること', async () => {
      const { user, currentImage } = setup(createLoadedImage({ objLens: 'x40' }));
      await user.click(screen.getByRole('tab', { name: '倒立顕微鏡' }));
      expect(currentImage()).toMatchObject({
        microscopeType: 'inverted',
        objLens: 'x200',
      });
    });

    it('正立顕微鏡に戻しても倍率を引き継ぐこと', async () => {
      const { user, currentImage } = setup(
        createLoadedImage({ microscopeType: 'inverted', objLens: 'x100' })
      );
      await user.click(screen.getByRole('tab', { name: '正立顕微鏡' }));
      expect(currentImage()).toMatchObject({
        microscopeType: 'upright',
        objLens: 'x100',
      });
    });
  });

  describe('スケールバーの見た目', () => {
    it('スケールバーの色を変更できること', async () => {
      const { selects, choose, currentImage } = setup(createLoadedImage());
      await choose(selects()[1], 'black');
      expect(currentImage().scalebarColor).toBe('black');
    });

    it('背景の表示を切り替えられること', async () => {
      const { user, currentImage } = setup(createLoadedImage());
      const checkbox = screen.getByRole('checkbox', { name: '背景' });
      expect(checkbox).not.toBeChecked();

      await user.click(checkbox);
      expect(currentImage().scalebarBackground).toBe(true);
      expect(checkbox).toBeChecked();

      await user.click(checkbox);
      expect(currentImage().scalebarBackground).toBe(false);
    });

    it('文字の太さを変更すると設定と localStorage に保存されること', async () => {
      const { store, selects, choose } = setup(createLoadedImage());
      await choose(selects()[2], 'bold');
      expect(store.get(scalebarAtom).fontWeight).toBe('bold');
      expect(JSON.parse(localStorage.getItem('scalebar') ?? '{}')).toMatchObject({
        fontWeight: 'bold',
        fontSize: DEFAULT_SCALEBAR_STATE.fontSize,
      });
    });

    it('スケールバーの太さを変更すると設定と localStorage に保存されること', () => {
      const { store, inputs, commit } = setup(createLoadedImage());
      commit(inputs()[1], '24');
      expect(store.get(scalebarAtom).lineWidth).toBe(24);
      expect(JSON.parse(localStorage.getItem('scalebar') ?? '{}').lineWidth).toBe(24);
    });

    it('文字の大きさを変更すると設定と localStorage に保存されること', () => {
      const { store, inputs, commit } = setup(createLoadedImage());
      commit(inputs()[2], '120');
      expect(store.get(scalebarAtom).fontSize).toBe(120);
      expect(JSON.parse(localStorage.getItem('scalebar') ?? '{}').fontSize).toBe(120);
    });

    it('太さや文字の大きさに負の数を入れると既定値に戻すこと', () => {
      const { store, inputs, commit } = setup(createLoadedImage());
      act(() => {
        store.set(scalebarAtom, (prev) => ({ ...prev, lineWidth: 30, fontSize: 40 }));
      });
      expect(inputs()[1].value).toBe('30');

      commit(inputs()[1], '-1');
      commit(inputs()[2], '-1');

      expect(toast.error).toHaveBeenCalledWith('負の数は入力できません');
      expect(store.get(scalebarAtom)).toMatchObject({
        lineWidth: DEFAULT_SCALEBAR_STATE.lineWidth,
        fontSize: DEFAULT_SCALEBAR_STATE.fontSize,
      });
    });
  });

  describe('スケールバーの長さ', () => {
    it('表示中の顕微鏡の種類と倍率の長さだけを変更すること', () => {
      const { store, inputs, commit } = setup(
        createLoadedImage({ microscopeType: 'inverted', objLens: 'x100' })
      );
      commit(inputs()[0], '250');

      const length = store.get(scalebarLengthAtom);
      expect(length.inverted.x100).toBe(250);
      expect(length.inverted.x200).toBe(DEFAULT_SCALEBAR_LENGTH.inverted.x200);
      expect(length.upright).toEqual(DEFAULT_SCALEBAR_LENGTH.upright);
    });

    it('負の数を入れるとその倍率の初期の長さに戻すこと', () => {
      const { store, inputs, commit } = setup(createLoadedImage({ objLens: 'x40' }));
      commit(inputs()[0], '300');
      expect(store.get(scalebarLengthAtom).upright.x40).toBe(300);

      commit(inputs()[0], '-10');
      expect(toast.error).toHaveBeenCalledWith('負の数は入力できません');
      expect(store.get(scalebarLengthAtom).upright.x40).toBe(
        DEFAULT_SCALEBAR_LENGTH.upright.x40
      );
    });

    it('倍率ごとに変更した長さを覚えていること', async () => {
      const { inputs, commit, selects, choose } = setup(
        createLoadedImage({ objLens: 'x200' })
      );
      commit(inputs()[0], '70');
      await choose(selects()[0], 'x100');
      expect(inputs()[0].value).toBe(String(DEFAULT_SCALEBAR_LENGTH.upright.x100));
      await choose(selects()[0], 'x200');
      expect(inputs()[0].value).toBe('70');
    });
  });
});
