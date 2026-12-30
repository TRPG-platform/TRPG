import type { WeaponId } from './attackRules';
import flame from './weapons/flame.svg';
import gun from './weapons/gun.svg';
import hammer from './weapons/hammer.svg';
import saw from './weapons/saw.svg';
import takoyaki from './weapons/takoyaki.svg';
import termite from './weapons/termite.svg';

/** 武器圖案（自己畫的 SVG），工具列和手上的武器共用。 */
export const WEAPON_IMAGES: Record<WeaponId, string> = {
  hammer,
  gun,
  flame,
  saw,
  termite,
  takoyaki,
};

export function loadWeaponImages(): Record<WeaponId, HTMLImageElement> {
  const entries = Object.entries(WEAPON_IMAGES).map(([id, src]) => {
    // 先給寬高：Firefox 不會把沒有固定大小的 SVG 畫到 canvas 上
    const image = new Image(96, 96);
    image.src = src;
    return [id, image];
  });
  return Object.fromEntries(entries) as Record<WeaponId, HTMLImageElement>;
}
