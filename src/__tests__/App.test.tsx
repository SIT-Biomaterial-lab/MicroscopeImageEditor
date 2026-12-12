import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider, createStore } from 'jotai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/Picture', () => ({
  default: () => <div data-testid="mock-picture" />,
}));

const mocks = vi.hoisted(() => ({
  readFilesInner: vi.fn<(files: File[]) => void>(),
  readFiles: vi.fn(),
}));
vi.mock('@/util/readFile', () => ({ readFiles: mocks.readFiles }));

import App from '@/App';

const renderApp = () =>
  render(
    <Provider store={createStore()}>
      <App />
    </Provider>
  );

const dropFiles = (target: HTMLElement, files: File[]) =>
  act(async () => {
    fireEvent.drop(target, {
      dataTransfer: {
        files,
        items: files.map((file) => ({
          kind: 'file',
          type: file.type,
          getAsFile: () => file,
        })),
        types: ['Files'],
      },
    });
    // react-dropzone はファイルの取り出しを非同期で行う
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe('App', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.readFilesInner.mockClear();
    mocks.readFiles.mockReset().mockReturnValue(mocks.readFilesInner);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ヘッダー、画像一覧、設定パネルを表示すること', () => {
    renderApp();
    expect(screen.getByText('顕微鏡画像編集屋さん')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ファイルを選択' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'すべて保存' })).toBeDisabled();
    expect(screen.getByText('スケールバーの長さ')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '正立顕微鏡' })).toBeInTheDocument();
  });

  it('画面に画像ファイルをドロップすると読み込みを開始すること', async () => {
    renderApp();
    const file = new File(['dummy'], 'dropped_x200.png', { type: 'image/png' });
    const dropzone = screen.getByText('スケールバーの長さ').closest('.flex-grow');

    await dropFiles(dropzone as HTMLElement, [file]);

    await vi.waitFor(() => expect(mocks.readFilesInner).toHaveBeenCalledTimes(1));
    expect(mocks.readFilesInner.mock.calls[0][0].map((f) => f.name)).toEqual([
      'dropped_x200.png',
    ]);
  });

  it('画像以外のファイルをドロップしても読み込まないこと', async () => {
    renderApp();
    const file = new File(['dummy'], 'notes.txt', { type: 'text/plain' });
    const dropzone = screen.getByText('スケールバーの長さ').closest('.flex-grow');

    await dropFiles(dropzone as HTMLElement, [file]);

    await vi.waitFor(() => expect(mocks.readFilesInner).toHaveBeenCalledTimes(1));
    expect(mocks.readFilesInner.mock.calls[0][0]).toEqual([]);
  });

  it('ページを離れる前に確認を出し、アンマウント時に解除すること', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = renderApp();

    const handler = add.mock.calls.find(([type]) => type === 'beforeunload')?.[1];
    expect(handler).toBeTypeOf('function');

    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    unmount();
    expect(remove).toHaveBeenCalledWith('beforeunload', handler);
  });
});
