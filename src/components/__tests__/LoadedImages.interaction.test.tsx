import { fireEvent, render, screen } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  execDownload: vi.fn<(name: string) => void>(),
  readFilesInner: vi.fn<(files: File[]) => void>(),
  readFiles: vi.fn(),
}));

vi.mock('@/components/Picture', async () => {
  const React = await import('react');
  return {
    default: React.forwardRef<unknown, { imageId?: symbol }>((props, ref) => {
      React.useImperativeHandle(ref, () => ({
        execDownload: () => mocks.execDownload(String(props.imageId?.description)),
      }));
      return <div data-testid="mock-picture" />;
    }),
  };
});

vi.mock('@/util/readFile', () => ({
  readFiles: mocks.readFiles,
}));

import LoadedImages from '@/components/LoadedImages';
import { imageAtom, selectedIdAtom } from '@/state/imageState';
import { createLoadedImage } from '@/test/factories';

const createImages = () => [
  createLoadedImage({ id: Symbol('first'), name: 'first.png' }),
  createLoadedImage({ id: Symbol('second'), name: 'second.png' }),
];

const setup = (images = createImages()) => {
  const store = createStore();
  store.set(imageAtom, images);
  const view = render(
    <Provider store={store}>
      <LoadedImages />
    </Provider>
  );
  return { store, images, ...view };
};

describe('LoadedImages の操作', () => {
  beforeEach(() => {
    mocks.execDownload.mockClear();
    mocks.readFilesInner.mockClear();
    mocks.readFiles.mockReset().mockReturnValue(mocks.readFilesInner);
  });

  it('読み込んだ画像をすべて一覧に表示すること', () => {
    setup();
    expect(screen.getByText('first.png')).toBeInTheDocument();
    expect(screen.getByText('second.png')).toBeInTheDocument();
    expect(screen.getAllByTestId('mock-picture')).toHaveLength(2);
  });

  it('一覧の画像をクリックすると選択され、枠で強調されること', () => {
    const { store, images } = setup();
    fireEvent.click(screen.getByText('second.png'));
    expect(store.get(selectedIdAtom)).toBe(images[1].id);

    const frame = (name: string) =>
      screen.getByText(name).parentElement?.firstElementChild;
    expect(frame('second.png')).not.toHaveClass('border-transparent');
    expect(frame('first.png')).toHaveClass('border-transparent');
  });

  it('「すべて保存」で一覧のすべての画像を保存すること', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'すべて保存' }));
    expect(mocks.execDownload.mock.calls.map(([name]) => name).sort()).toEqual([
      'first',
      'second',
    ]);
  });

  it('削除した画像は「すべて保存」の対象から外れること', () => {
    const { store, images } = setup();
    fireEvent.mouseOver(screen.getByText('first.png'));
    const deleteButton = screen
      .getAllByRole('button')
      .find((b) => !b.textContent?.trim());
    fireEvent.click(deleteButton as HTMLElement);

    expect(store.get(imageAtom)).toEqual([images[1]]);
    expect(screen.queryByText('first.png')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'すべて保存' }));
    expect(mocks.execDownload.mock.calls).toEqual([['second']]);
  });

  it('選択中の画像を削除すると選択も解除されること', () => {
    const { store, images } = setup();
    fireEvent.click(screen.getByText('first.png'));
    expect(store.get(selectedIdAtom)).toBe(images[0].id);

    fireEvent.mouseOver(screen.getByText('first.png'));
    const deleteButton = screen
      .getAllByRole('button')
      .find((b) => !b.textContent?.trim());
    fireEvent.click(deleteButton as HTMLElement);

    expect(store.get(selectedIdAtom)).toBeUndefined();
    expect(store.get(imageAtom)).toEqual([images[1]]);
  });

  it('選択していない画像を削除しても選択は変わらないこと', () => {
    const { store, images } = setup();
    fireEvent.click(screen.getByText('second.png'));
    fireEvent.mouseOver(screen.getByText('first.png'));
    const deleteButton = screen
      .getAllByRole('button')
      .find((b) => !b.textContent?.trim());
    fireEvent.click(deleteButton as HTMLElement);
    expect(store.get(selectedIdAtom)).toBe(images[1].id);
  });

  it('マウスが離れると削除ボタンを隠すこと', () => {
    setup([createLoadedImage({ name: 'only.png' })]);
    const item = screen.getByText('only.png');
    fireEvent.mouseOver(item);
    expect(screen.getAllByRole('button')).toHaveLength(3);
    fireEvent.mouseLeave(item.parentElement as HTMLElement);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('ファイルを選択すると読み込みを開始し、同じファイルを選び直せるよう入力を空にすること', () => {
    const { container } = setup([]);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['dummy'], 'new_x100.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [file] } });

    expect(mocks.readFiles).toHaveBeenCalledTimes(1);
    expect(mocks.readFilesInner).toHaveBeenCalledWith([file]);
    expect(input.value).toBe('');
    expect(input.multiple).toBe(true);
    expect(input.accept).toBe('image/*');
  });

  it('「ファイルを選択」ボタンでファイル選択ダイアログを開くこと', () => {
    const click = vi
      .spyOn(HTMLInputElement.prototype, 'click')
      .mockImplementation(() => {});
    setup([]);
    fireEvent.click(screen.getByRole('button', { name: 'ファイルを選択' }));
    expect(click).toHaveBeenCalledTimes(1);
    click.mockRestore();
  });
});
