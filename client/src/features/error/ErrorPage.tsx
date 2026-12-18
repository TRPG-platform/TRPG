import { useEffect, useState } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import './ErrorPage.css';

// 全站錯誤頁「大失敗」：任何頁面在顯示時出錯，都換成這一頁（App.tsx 的 errorElement）。
// 畫面是一張百分骰判定卡：兩顆骰子轉一下後停在 00 和 0，合起來是 100（大失敗）。
//
// 這一頁要越簡單越好，免得錯誤頁自己也壞掉：不呼叫 API、不用 TopNav、不讀登入狀態。
// 兩個按鈕都整頁重新載入，把可能壞掉的狀態清掉。

const ROLL_TICKS = 15;
const ROLL_INTERVAL_MS = 70;

/** 開發模式下顯示的錯誤訊息；正式環境不顯示。 */
function describeError(error: unknown): string {
  if (isRouteErrorResponse(error)) return `${error.status} ${error.statusText}`;
  if (error instanceof Error) return error.message;
  return String(error);
}

/** 系統或帳號設定（#105）開了「減少動畫」時，骰子不轉。 */
function isReducedMotion(): boolean {
  return (
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.hasAttribute('data-reduce-motion')
  );
}

/** 擲骰動畫：轉一下後一定停在十位 00、個位 0。 */
function useCriticalFailRoll() {
  const [faces, setFaces] = useState({ tens: 0, ones: 0 });
  const [isRolling, setIsRolling] = useState(() => !isReducedMotion());

  useEffect(() => {
    if (!isRolling) return;
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      if (ticks >= ROLL_TICKS) {
        window.clearInterval(timer);
        setFaces({ tens: 0, ones: 0 });
        setIsRolling(false);
        return;
      }
      setFaces({ tens: Math.floor(Math.random() * 10) * 10, ones: Math.floor(Math.random() * 10) });
    }, ROLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isRolling]);

  // 百分骰：00 + 0 算 100
  const total = faces.tens + faces.ones === 0 ? 100 : faces.tens + faces.ones;
  return { faces, total, isRolling };
}

export default function ErrorPage() {
  const error = useRouteError();
  const { faces, total, isRolling } = useCriticalFailRoll();
  const dieClass = `error-page__die${isRolling ? ' is-rolling' : ''}`;

  return (
    <main className="error-page">
      <section className="error-page__card">
        <p className="error-page__label">D100 判定</p>
        <div className="error-page__dice" aria-hidden="true">
          <span className={dieClass}>{String(faces.tens).padStart(2, '0')}</span>
          <span className={dieClass}>{faces.ones}</span>
        </div>
        <p className="error-page__total" aria-hidden="true">
          {total}
        </p>
        <span className="error-page__badge">
          <span aria-hidden="true">✕</span> 大失敗
        </span>
        <h1 className="error-page__title">這一步擲出了大失敗</h1>
        <p className="error-page__text">
          畫面出了意外，沒辦法繼續顯示。
          <br />
          重新整理後再試一次；沒有儲存的內容可能需要重填。
        </p>
        {import.meta.env.DEV && <pre className="error-page__detail">{describeError(error)}</pre>}
        <div className="error-page__actions">
          <button
            type="button"
            className="error-page__button error-page__button--primary"
            onClick={() => window.location.reload()}
          >
            重新整理
          </button>
          <button
            type="button"
            className="error-page__button"
            onClick={() => window.location.assign('/')}
          >
            回到首頁
          </button>
        </div>
      </section>
    </main>
  );
}
