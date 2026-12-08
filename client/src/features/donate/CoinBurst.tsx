import type { CSSProperties } from 'react';

/** 一枚噴出去的金幣：往哪飛、飛多高、落多低、轉幾圈、多久後出發。 */
export interface Coin {
  x: number;
  peak: number;
  fall: number;
  spin: number;
  delay: number;
  duration: number;
}

interface CoinBurstProps {
  coins: Coin[];
}

/**
 * 小豬撲滿裝滿時，從投幣孔噴出的金幣（DonatePage）。
 * 每枚金幣先往上衝到 peak、再落到 fall，像拋物線；數值由 DonatePage 在點擊時隨機產生。
 * 純裝飾：螢幕閱讀器略過，也不擋點擊。
 */
export default function CoinBurst({ coins }: CoinBurstProps) {
  return (
    <div className="coin-burst" aria-hidden="true">
      {coins.map((coin, index) => (
        <span
          key={index}
          className="coin-burst__coin"
          style={
            {
              '--coin-x': `${coin.x}px`,
              '--coin-peak': `${coin.peak}px`,
              '--coin-fall': `${coin.fall}px`,
              '--coin-spin': `${coin.spin}deg`,
              animationDelay: `${coin.delay}ms`,
              animationDuration: `${coin.duration}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
