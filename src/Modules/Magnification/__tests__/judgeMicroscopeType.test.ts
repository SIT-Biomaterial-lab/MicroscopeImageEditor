import {
  INVERTED_OBJLENS_OPTIONS,
  UPRIGHT_OBJLENS_OPTIONS,
} from '@/type/options';
import { createLoadedImage } from '@/test/factories';
import { describe, it, expect } from 'vitest';
import {
  isUprightObjlensOption,
  isInvertedObjlensOption,
  isMicroscopeType,
  isSafeMTypeOLPair,
  isSafeLoadedImage,
} from '@/Modules/Magnification/judgeMicroscopeType';

describe('judgeMicroscopeType のユーティリティ', () => {
  it('upright の対物レンズオプションを判定できること', () => {
    expect(isUprightObjlensOption('x40')).toBe(true);
    expect(isUprightObjlensOption('x100')).toBe(true);
  });

  it('inverted の対物レンズオプションを判定できること', () => {
    expect(isInvertedObjlensOption('x100')).toBe(true);
    expect(isInvertedObjlensOption('x40')).toBe(false);
  });

  it('顕微鏡タイプを判定できること', () => {
    expect(isMicroscopeType('upright')).toBe(true);
    expect(isMicroscopeType('inverted')).toBe(true);
    expect(isMicroscopeType('foo')).toBe(false);
  });

  it('顕微鏡タイプと対物レンズの組が有効か検証できること', () => {
    expect(isSafeMTypeOLPair({ microscopeType: 'upright', objLens: 'x40' })).toBe(true);
    expect(isSafeMTypeOLPair({ microscopeType: 'inverted', objLens: 'x40' })).toBe(false);
  });

  it('すべての有効な組み合わせを有効と判定すること', () => {
    UPRIGHT_OBJLENS_OPTIONS.forEach((objLens) => {
      expect(isSafeMTypeOLPair({ microscopeType: 'upright', objLens })).toBe(true);
    });
    INVERTED_OBJLENS_OPTIONS.forEach((objLens) => {
      expect(isSafeMTypeOLPair({ microscopeType: 'inverted', objLens })).toBe(true);
    });
  });

  it('倒立顕微鏡にない倍率 (x40, x500) を無効と判定すること', () => {
    expect(isSafeMTypeOLPair({ microscopeType: 'inverted', objLens: 'x40' })).toBe(false);
    expect(isSafeMTypeOLPair({ microscopeType: 'inverted', objLens: 'x500' })).toBe(false);
  });

  it('未知の顕微鏡タイプや倍率を無効と判定すること', () => {
    expect(isSafeMTypeOLPair({ microscopeType: 'confocal', objLens: 'x100' })).toBe(false);
    expect(isSafeMTypeOLPair({ microscopeType: 'upright', objLens: 'x1000' })).toBe(false);
    expect(isSafeMTypeOLPair({ microscopeType: 'upright', objLens: 'xundefined' })).toBe(false);
    expect(isUprightObjlensOption('')).toBe(false);
    expect(isInvertedObjlensOption('')).toBe(false);
  });

  it('LoadedImage の顕微鏡タイプと倍率の組を検証できること', () => {
    expect(isSafeLoadedImage(createLoadedImage())).toBe(true);
    expect(
      isSafeLoadedImage({
        ...createLoadedImage(),
        microscopeType: 'inverted',
        objLens: 'x40',
      })
    ).toBe(false);
  });
});
