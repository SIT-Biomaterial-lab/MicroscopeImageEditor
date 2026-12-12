import { fireEvent, render, screen } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const picture = vi.hoisted(() => ({
  props: undefined as Record<string, unknown> | undefined,
  execDownload: vi.fn(),
}));

// Picture は Konva に依存するので、渡された props を記録する部品に差し替える
vi.mock('@/components/Picture', async () => {
  const React = await import('react');
  return {
    default: React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      picture.props = props;
      React.useImperativeHandle(ref, () => ({
        execDownload: picture.execDownload,
      }));
      return <div data-testid="mock-picture" />;
    }),
  };
});

import Workbench from '@/components/Workbench';
import { imageAtom, selectedIdAtom } from '@/state/imageState';
import { createLoadedImage } from '@/test/factories';

const setup = () => {
  const store = createStore();
  const view = render(
    <Provider store={store}>
      <Workbench />
    </Provider>
  );
  return { store, ...view };
};

describe('Workbench コンポーネント', () => {
  beforeEach(() => {
    picture.props = undefined;
    picture.execDownload.mockClear();
  });

  it('画像を選択していないときはファイル名と保存ボタンを表示しないこと', () => {
    setup();
    expect(screen.getByTestId('mock-picture')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument();
    expect(picture.props?.imageId).toBeUndefined();
  });

  it('選択した画像を編集可能な状態で表示し、ファイル名を出すこと', () => {
    const image = createLoadedImage({ name: 'selected_x100.png' });
    const store = createStore();
    store.set(imageAtom, [createLoadedImage({ name: 'other.png' }), image]);
    store.set(selectedIdAtom, image.id);
    render(
      <Provider store={store}>
        <Workbench />
      </Provider>
    );

    expect(screen.getByText('selected_x100.png')).toBeInTheDocument();
    expect(screen.queryByText('other.png')).not.toBeInTheDocument();
    expect(picture.props).toMatchObject({
      imageId: image.id,
      downloadable: true,
      draggable: true,
    });
  });

  it('保存ボタンを押すと表示中の画像を保存すること', () => {
    const image = createLoadedImage();
    const store = createStore();
    store.set(imageAtom, [image]);
    store.set(selectedIdAtom, image.id);
    render(
      <Provider store={store}>
        <Workbench />
      </Provider>
    );

    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(picture.execDownload).toHaveBeenCalledTimes(1);
  });

  it('選択中の画像が一覧からなくなったら選択を解除すること', () => {
    const { store } = setup();
    const image = createLoadedImage();
    // 一覧にない id が選択された状態を作る
    store.set(selectedIdAtom, image.id);
    return vi.waitFor(() => {
      expect(store.get(selectedIdAtom)).toBeUndefined();
      expect(
        screen.queryByRole('button', { name: '保存' })
      ).not.toBeInTheDocument();
    });
  });
});
