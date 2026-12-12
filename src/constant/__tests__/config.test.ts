import { describe, expect, it } from 'vitest';
import { DEFAULT_SCALEBAR_LENGTH, DPM_CONFIG } from '@/constant/config';
import {
  INVERTED_OBJLENS_OPTIONS,
  UPRIGHT_OBJLENS_OPTIONS,
} from '@/type/options';

// 校正値はスケールバーの正しさに直結する。
// 意図せず書き換わったときに気づけるよう、値そのものを固定する。
// 機材の変更などで校正値を更新するときは、このテストも一緒に更新する。
describe('顕微鏡の校正値 (DPM_CONFIG)', () => {
  it('正立顕微鏡の校正値が変わっていないこと', () => {
    expect(DPM_CONFIG.upright).toEqual({
      x40: 689812.36,
      x100: 1724660.68,
      x200: 3449528.42,
      x400: 6877051.66,
      x500: 8572662.97,
    });
  });

  it('倒立顕微鏡の校正値が変わっていないこと', () => {
    expect(DPM_CONFIG.inverted).toEqual({
      x100: 2208661.13,
      x200: 4263696.05,
      x400: 5791752.76,
    });
  });

  it('倍率が上がるほど 1 m あたりのピクセル数が増えること', () => {
    const upright = UPRIGHT_OBJLENS_OPTIONS.map((lens) => DPM_CONFIG.upright[lens]);
    const inverted = INVERTED_OBJLENS_OPTIONS.map(
      (lens) => DPM_CONFIG.inverted[lens]
    );
    [upright, inverted].forEach((values) => {
      values.slice(1).forEach((value, i) => {
        expect(value).toBeGreaterThan(values[i]);
      });
    });
  });

  it('選択できるすべての倍率に校正値と初期の長さが定義されていること', () => {
    expect(Object.keys(DPM_CONFIG.upright)).toEqual([...UPRIGHT_OBJLENS_OPTIONS]);
    expect(Object.keys(DPM_CONFIG.inverted)).toEqual([
      ...INVERTED_OBJLENS_OPTIONS,
    ]);
    expect(Object.keys(DEFAULT_SCALEBAR_LENGTH.upright)).toEqual([
      ...UPRIGHT_OBJLENS_OPTIONS,
    ]);
    expect(Object.keys(DEFAULT_SCALEBAR_LENGTH.inverted)).toEqual([
      ...INVERTED_OBJLENS_OPTIONS,
    ]);
  });
});
