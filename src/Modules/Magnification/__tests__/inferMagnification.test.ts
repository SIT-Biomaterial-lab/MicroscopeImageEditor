import { describe, it, expect } from 'vitest';
import { inferMagnification } from '@/Modules/Magnification/inferMagnification';

describe('inferMagnification のテスト', () => {
  it('ファイル名から x100 を解析できること', () => {
    const a = inferMagnification('sample_x100.png', { height: 1000, width: 1000 });
    expect(a.objLens).toBe('x100');

    const b = inferMagnification('sample100x.png', { height: 1000, width: 1000 });
    expect(b.objLens).toBe('x100');

    const c = inferMagnification('sample100倍.png', { height: 1000, width: 1000 });
    expect(c.objLens).toBe('x100');
  });

  it('解析した objLens が顕微鏡タイプと一致しない場合に x200 にフォールバックすること', () => {
    // name contains x40 but dimensions suggest inverted -> mismatch
    const res = inferMagnification('image_x40.jpg', { height: 1460, width: 1938 });
    expect(res.microscopeType).toBe('inverted');
    // since x40 is not valid for inverted, it should fallback to x200
    expect(res.objLens).toBe('x200');
  });

  it('特定の解像度で倒立型（inverted）を推定できること', () => {
    const res = inferMagnification('no_mag.jpg', { height: 1460, width: 1938 });
    expect(res.microscopeType).toBe('inverted');
  });

  it('その他のサイズでは upright を返すこと', () => {
    const res = inferMagnification('no_mag.jpg', { height: 1000, width: 1000 });
    expect(res.microscopeType).toBe('upright');
  });

  const upright = { height: 1440, width: 1920 };
  const inverted = { height: 1460, width: 1938 };

  it.each([
    ['x40', 'tissue_x40.tif'],
    ['x100', 'tissue_X100.tif'],
    ['x200', 'tissue_×200.tif'],
    ['x400', 'tissue_ｘ400.tif'],
    ['x500', 'tissue_✕500.tif'],
    ['x40', 'tissue_40x.tif'],
    ['x100', 'tissue_100X.tif'],
    ['x200', 'tissue_200×.tif'],
    ['x400', 'tissue_400倍.tif'],
    ['x500', 'tissue_500ｘ.tif'],
  ])('正立顕微鏡で %s を %s から読み取れること', (expected, name) => {
    expect(inferMagnification(name, upright)).toEqual({
      microscopeType: 'upright',
      objLens: expected,
    });
  });

  it.each(['x100', 'x200', 'x400'])(
    '倒立顕微鏡で %s をファイル名から読み取れること',
    (objLens) => {
      expect(inferMagnification(`sample_${objLens}.png`, inverted)).toEqual({
        microscopeType: 'inverted',
        objLens,
      });
    }
  );

  it('ファイル名に倍率がないときは x200 を返すこと', () => {
    expect(inferMagnification('sample.png', upright).objLens).toBe('x200');
    expect(inferMagnification('sample.png', inverted).objLens).toBe('x200');
  });

  it('対応していない倍率は x200 にフォールバックすること', () => {
    expect(inferMagnification('sample_x60.png', upright).objLens).toBe('x200');
  });

  it('倍率を表す記号がない数字だけでは倍率とみなさないこと', () => {
    expect(inferMagnification('sample_400.png', upright).objLens).toBe('x200');
  });

  it('倍率が複数書かれているときは最初のものを使うこと', () => {
    expect(inferMagnification('x100_then_x400.png', upright).objLens).toBe(
      'x100'
    );
  });

  it('倒立顕微鏡の解像度は ±5 ピクセルの誤差まで許容すること', () => {
    expect(
      inferMagnification('a.png', { width: 1943, height: 1465 }).microscopeType
    ).toBe('inverted');
    expect(
      inferMagnification('a.png', { width: 1933, height: 1455 }).microscopeType
    ).toBe('inverted');
  });

  it('誤差が 5 ピクセルを超えたら正立顕微鏡として扱うこと', () => {
    expect(
      inferMagnification('a.png', { width: 1944, height: 1460 }).microscopeType
    ).toBe('upright');
    expect(
      inferMagnification('a.png', { width: 1938, height: 1454 }).microscopeType
    ).toBe('upright');
  });

  it('幅と高さが入れ替わった画像は正立顕微鏡として扱うこと', () => {
    expect(
      inferMagnification('a.png', { width: 1460, height: 1938 }).microscopeType
    ).toBe('upright');
  });
});
