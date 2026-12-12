import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({
  toast: { error: vi.fn() },
}));

import { toast } from 'sonner';
import NumericInput from '@/components/NumericInput';

const setup = (
  props: Partial<React.ComponentProps<typeof NumericInput>> = {}
) => {
  const setOuterState = vi.fn();
  const view = render(
    <NumericInput
      outerState={50}
      setOuterState={setOuterState}
      disabled={false}
      {...props}
    />
  );
  const input = screen.getByRole('spinbutton') as HTMLInputElement;
  return { setOuterState, input, ...view };
};

describe('NumericInput コンポーネント', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
  });

  it('外から渡された値を表示すること', () => {
    const { input } = setup({ outerState: 123 });
    expect(input.value).toBe('123');
  });

  it('入力中は確定せず、フォーカスが外れたときに確定すること', async () => {
    const user = userEvent.setup();
    const { input, setOuterState } = setup();
    setOuterState.mockClear();

    await user.clear(input);
    await user.type(input, '80');
    expect(setOuterState).not.toHaveBeenCalled();

    await user.tab();
    expect(setOuterState).toHaveBeenCalledWith(80);
    expect(input.value).toBe('80');
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('Enter キーで確定すること', async () => {
    const user = userEvent.setup();
    const { input, setOuterState } = setup();
    setOuterState.mockClear();

    await user.clear(input);
    await user.type(input, '12.5{Enter}');
    expect(setOuterState).toHaveBeenCalledWith(12.5);
    expect(input).not.toHaveFocus();
  });

  it('空のまま確定するとエラーを表示して既定値に戻すこと', () => {
    const { input, setOuterState } = setup({ defaultValue: 75 });
    setOuterState.mockClear();

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);

    expect(toast.error).toHaveBeenCalledWith('有効な数値を入力してください');
    expect(setOuterState).toHaveBeenCalledWith(75);
    expect(input.value).toBe('75');
  });

  it('既定値を指定しないときは 0 に戻すこと', () => {
    const { input, setOuterState } = setup();
    setOuterState.mockClear();

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(setOuterState).toHaveBeenCalledWith(0);
  });

  it('rejectNegative のとき負の数はエラーを表示して既定値に戻すこと', () => {
    const { input, setOuterState } = setup({
      rejectNegative: true,
      defaultValue: 10,
    });
    setOuterState.mockClear();

    fireEvent.change(input, { target: { value: '-5' } });
    fireEvent.blur(input);

    expect(toast.error).toHaveBeenCalledWith('負の数は入力できません');
    expect(setOuterState).toHaveBeenCalledWith(10);
    expect(input.value).toBe('10');
  });

  it('rejectNegative でないときは負の数をそのまま確定すること', () => {
    const { input, setOuterState } = setup();
    setOuterState.mockClear();

    fireEvent.change(input, { target: { value: '-5' } });
    fireEvent.blur(input);

    expect(toast.error).not.toHaveBeenCalled();
    expect(setOuterState).toHaveBeenCalledWith(-5);
  });

  it('rejectNegative でも 0 は確定できること', () => {
    const { input, setOuterState } = setup({ rejectNegative: true });
    setOuterState.mockClear();

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.blur(input);

    expect(toast.error).not.toHaveBeenCalled();
    expect(setOuterState).toHaveBeenCalledWith(0);
  });

  it('外の値が変わったら表示を更新すること', () => {
    const setOuterState = vi.fn();
    const { rerender } = render(
      <NumericInput outerState={50} setOuterState={setOuterState} disabled={false} />
    );
    rerender(
      <NumericInput outerState={200} setOuterState={setOuterState} disabled={false} />
    );
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('200');
  });

  it('disabled のときは入力できないこと', () => {
    const { input } = setup({ disabled: true });
    expect(input).toBeDisabled();
  });
});
