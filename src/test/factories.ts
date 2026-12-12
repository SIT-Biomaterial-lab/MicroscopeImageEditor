import { LoadedImage } from '@/type/imageState';

/**
 * テスト用の LoadedImage を作るヘルパー。
 * 指定しなかった項目は「正立顕微鏡・x200・白のスケールバー」になる。
 */
export const createLoadedImage = (
  overrides: Partial<LoadedImage> = {}
): LoadedImage => {
  const image = new Image();
  return {
    id: Symbol('test-image'),
    originImage: image,
    editedImage: image,
    imageColor: 'default',
    name: 'sample_x200.png',
    scalebarColor: 'white',
    scalebarBackground: false,
    scalebarBackgroundPadding: 15,
    microscopeType: 'upright',
    objLens: 'x200',
    ...overrides,
  } as LoadedImage;
};
