import { useEffect, useState } from 'react';
import TopNav from '../../components/TopNav';
import CoinBurst, { type Coin } from './CoinBurst';
import piggyBank1 from './piggy-bank-1.webp';
import piggyBank2 from './piggy-bank-2.webp';
import piggyBank3 from './piggy-bank-3.webp';
import piggyBank4 from './piggy-bank-4.webp';
import './DonatePage.css';

/** 預設金額（新台幣）。實際金額等金流定案後再和團隊確認。 */
const PRESET_AMOUNTS = [100, 300, 500];

/** 小豬撲滿由空到滿的四張圖，點一下換下一張，最後一張之後回到第一張。 */
const PIGGY_BANK_IMAGES = [piggyBank1, piggyBank2, piggyBank3, piggyBank4];
const FULL_INDEX = PIGGY_BANK_IMAGES.length - 1;

/** 裝滿時噴出幾枚金幣，以及整段動畫最長多久（毫秒），之後把金幣拿掉。 */
const COIN_COUNT = 28;
const COIN_BURST_MS = 1600;

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

/** 產生一次噴發的金幣：往左右散開、先往上再往下落。 */
function createCoins(): Coin[] {
  return Array.from({ length: COIN_COUNT }, () => ({
    x: randomBetween(-220, 220),
    peak: randomBetween(-200, -90),
    fall: randomBetween(120, 260),
    spin: randomBetween(-720, 720),
    delay: randomBetween(0, 200),
    duration: randomBetween(1000, 1350),
  }));
}

/**
 * 贊助頁（app-shell「Donate button」）。
 * 金流商還沒決定，所以只能選金額，「前往付款」先停用並說明原因。
 */
export default function DonatePage() {
  const [preset, setPreset] = useState<number | 'custom'>(PRESET_AMOUNTS[0]);
  const [customAmount, setCustomAmount] = useState('');
  const [piggyIndex, setPiggyIndex] = useState(0);
  const [burst, setBurst] = useState<{ id: number; coins: Coin[] } | null>(null);

  // 裝滿後等金幣噴完（減少動態效果時沒有金幣，一樣等這段時間），
  // 拿掉金幣並把撲滿換回第一張空的圖
  useEffect(() => {
    if (piggyIndex !== FULL_INDEX) return;
    const timer = window.setTimeout(() => {
      setBurst(null);
      setPiggyIndex(0);
    }, COIN_BURST_MS);
    return () => window.clearTimeout(timer);
  }, [piggyIndex]);

  function shakePiggyBank() {
    const next = (piggyIndex + 1) % PIGGY_BANK_IMAGES.length;
    setPiggyIndex(next);
    // 換到最後一張（裝滿）時噴金幣；使用者開了「減少動態效果」就不噴
    if (next === FULL_INDEX && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setBurst({ id: Date.now(), coins: createCoins() });
    } else {
      setBurst(null);
    }
  }

  // 先載入其他三張圖，點的時候才不會閃一下空白
  useEffect(() => {
    PIGGY_BANK_IMAGES.slice(1).forEach((src) => {
      new Image().src = src;
    });
  }, []);

  const amount = preset === 'custom' ? Number(customAmount) : preset;
  const isAmountValid = Number.isInteger(amount) && amount > 0;

  return (
    <div className="donate">
      <TopNav />
      <main className="donate__layout">
        <h1>贊助 Takoyaki</h1>
        <p>喜歡這個跑團平台的話，歡迎請團隊吃章魚燒。</p>

        <section className="donate__panel" aria-labelledby="donate-amount-title">
          <div className="donate__form">
            <h2 id="donate-amount-title">選擇金額</h2>
            <div className="donate__amounts" role="radiogroup" aria-label="贊助金額">
              {PRESET_AMOUNTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={preset === value}
                  className="donate__amount"
                  onClick={() => setPreset(value)}
                >
                  NT$ {value}
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={preset === 'custom'}
                className="donate__amount"
                onClick={() => setPreset('custom')}
              >
                自訂金額
              </button>
            </div>

            {preset === 'custom' && (
              <label className="donate__custom">
                <span>NT$</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  placeholder="請輸入金額"
                  aria-label="自訂金額"
                  value={customAmount}
                  onChange={(event) => setCustomAmount(event.target.value)}
                />
              </label>
            )}

            <button
              type="button"
              className="donate__pay"
              disabled
              aria-describedby="donate-pay-note"
            >
              {isAmountValid ? `前往付款 NT$ ${amount}` : '前往付款'}
            </button>
            <p id="donate-pay-note" className="donate__note">
              金流尚未開放，目前無法付款。
            </p>
          </div>
          {/* 玻璃小豬撲滿：點一下就多裝一些金幣，裝滿時噴金幣，噴完回到空的 */}
          <div className="donate__piggy">
            <button
              type="button"
              className="donate__piggy-button"
              aria-label={`小豬撲滿（第 ${piggyIndex + 1} / ${PIGGY_BANK_IMAGES.length} 張），點一下換下一張`}
              onClick={shakePiggyBank}
            >
              <img src={PIGGY_BANK_IMAGES[piggyIndex]} alt="" width={720} height={480} />
            </button>
            {burst && <CoinBurst key={burst.id} coins={burst.coins} />}
          </div>
        </section>
      </main>
    </div>
  );
}
