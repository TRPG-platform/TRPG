import { useCallback, useEffect, useState } from 'react';
import { isMotionReduced } from '../../data/motionPreference';

/** 封面圖最多等多久（毫秒），超過就直接顯示筆記本。 */
const IMAGE_WAIT_MS = 800;

export type OpeningPhase = 'waiting' | 'playing' | 'done';

async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
}

/**
 * 進入頁面時要不要播翻開封面的動畫：圖片都準備好才播（playing），
 * 載入失敗、太慢，或使用者開了「減少動畫」時直接顯示筆記本（done）。
 * images 要傳固定的陣列，不能每次渲染都重新建立。
 */
export function useBookOpening(images: readonly string[]) {
  const [phase, setPhase] = useState<OpeningPhase>(() => (isMotionReduced() ? 'done' : 'waiting'));

  useEffect(() => {
    if (phase !== 'waiting') return;
    let active = true;
    const settle = (next: OpeningPhase) => {
      if (active) setPhase(next);
      active = false;
    };
    const timer = window.setTimeout(() => settle('done'), IMAGE_WAIT_MS);
    Promise.all(images.map(loadImage)).then(
      () => settle('playing'),
      () => settle('done'),
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [images, phase]);

  const endOpening = useCallback(() => setPhase('done'), []);

  return { phase, endOpening };
}
