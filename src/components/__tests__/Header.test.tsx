import { fireEvent, render, screen } from '@testing-library/react';
import Header from '@/components/Header';
import { describe, expect, it } from 'vitest';

describe('Header コンポーネント', () => {
  it('タイトルテキストが表示されること', () => {
    render(<Header />);
    expect(screen.getByText('顕微鏡画像編集屋さん')).toBeInTheDocument();
  });

  it('「使い方」を押すと使い方ガイドを表示すること', () => {
    render(<Header />);
    expect(screen.queryByText('使い方ガイド')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('使い方'));
    expect(screen.getByText('使い方ガイド')).toBeInTheDocument();
  });
});
