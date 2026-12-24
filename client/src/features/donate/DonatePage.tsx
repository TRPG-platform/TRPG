import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { DONATION_MAX_AMOUNT, DONATION_MIN_AMOUNT } from '@takoyaki/shared';
import TopNav from '../../components/TopNav';
import { createDonation, getDonationConfig, submitPaymentForm } from '../../data/donations';
import CoinBurst, { type Coin } from './CoinBurst';
import piggyBank1 from './piggy-bank-1.webp';
import piggyBank2 from './piggy-bank-2.webp';
import piggyBank3 from './piggy-bank-3.webp';
import piggyBank4 from './piggy-bank-4.webp';
import './DonatePage.css';

/** 預設金額（新台幣），2026-12-03 開會決定維持 100、300、500。 */
const PRESET_AMOUNTS = [100, 300, 500];

const AMOUNT_RULE_MESSAGE = `金額需為 ${DONATION_MIN_AMOUNT}–${DONATION_MAX_AMOUNT} 的整數`;

function isValidAmount(amount: number): boolean {
  return Number.isInteger(amount) && amount >= DONATION_MIN_AMOUNT && amount <= DONATION_MAX_AMOUNT;
}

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
 * 贊助頁（app-shell「Donate button」、donation-payment「Start a donation」）。
 * 選好金額按「前往付款」：後端建立訂單後，整頁換到綠界付款頁。
 */
export default function DonatePage() {
  const [preset, setPreset] = useState<number | 'custom'>(PRESET_AMOUNTS[0]);
  const [customAmount, setCustomAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [piggyIndex, setPiggyIndex] = useState(0);
  const [burst, setBurst] = useState<{ id: number; coins: Coin[] } | null>(null);
  const [isTestMode, setIsTestMode] = useState(false);

  // 後端用綠界測試環境時顯示「不會實際扣款」；讀不到設定就不顯示，不影響付款
  useEffect(() => {
    const controller = new AbortController();
    getDonationConfig(controller.signal)
      .then((config) => setIsTestMode(config.isTestMode))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // 在綠界付款頁按「上一頁」回來時，瀏覽器可能直接還原離開前的畫面（bfcache），
  // 按鈕會卡在「前往付款中…」，所以要恢復成可以再按
  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) setIsSubmitting(false);
    }
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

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
  const isAmountValid = isValidAmount(amount);
  // 自訂金額有填但不合規則時才提示；空白時只停用按鈕，不顯示提示
  const amountNote =
    preset === 'custom' && customAmount.trim() !== '' && !isAmountValid
      ? AMOUNT_RULE_MESSAGE
      : null;
  const note = payError ?? amountNote;

  async function startPayment() {
    if (!isAmountValid || isSubmitting) return;
    setIsSubmitting(true);
    setPayError(null);
    try {
      // 成功時整頁換到綠界，不用把 isSubmitting 改回來
      submitPaymentForm(await createDonation(amount));
    } catch (error) {
      setPayError(error instanceof Error ? error.message : '建立贊助失敗，請再試一次。');
      setIsSubmitting(false);
    }
  }

  return (
    <div className="donate">
      <TopNav />
      <main className="donate__layout">
        <h1>贊助 Takoyaki</h1>
        <p>喜歡這個跑團平台的話，歡迎請團隊吃章魚燒。</p>
        {isTestMode && <p className="donate__test-mode">目前為測試金流，不會實際扣款。</p>}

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
                  onClick={() => {
                    setPreset(value);
                    setPayError(null);
                  }}
                >
                  NT$ {value}
                </button>
              ))}
              <button
                type="button"
                role="radio"
                aria-checked={preset === 'custom'}
                className="donate__amount"
                onClick={() => {
                  setPreset('custom');
                  setPayError(null);
                }}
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
                  min={DONATION_MIN_AMOUNT}
                  max={DONATION_MAX_AMOUNT}
                  step={1}
                  placeholder={`${DONATION_MIN_AMOUNT}–${DONATION_MAX_AMOUNT}`}
                  aria-label="自訂金額"
                  aria-invalid={amountNote ? true : undefined}
                  aria-describedby="donate-pay-note"
                  value={customAmount}
                  onChange={(event) => {
                    setCustomAmount(event.target.value);
                    setPayError(null);
                  }}
                />
              </label>
            )}

            <button
              type="button"
              className="donate__pay"
              disabled={!isAmountValid || isSubmitting}
              aria-describedby="donate-pay-note"
              onClick={startPayment}
            >
              {isSubmitting ? '前往付款中…' : isAmountValid ? `前往付款 NT$ ${amount}` : '前往付款'}
            </button>
            {/* 一直留著這個區塊，讓螢幕閱讀器讀得到之後出現的提示（aria-live） */}
            <p id="donate-pay-note" className="donate__note" aria-live="polite">
              {note}
            </p>
            <Link to="/donate/history" className="donate__history-link">
              我的贊助紀錄
            </Link>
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
