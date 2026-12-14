import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { Donation } from '@takoyaki/shared';
import TopNav from '../../components/TopNav';
import { getDonation } from '../../data/donations';
import './DonatePage.css';

/** 還在處理中時每 3 秒重查一次，最多 10 次（donation-payment「Payment result page」） */
const POLL_INTERVAL_MS = 3000;
const MAX_POLLS = 10;

type ResultState =
  | { kind: 'loading' }
  | { kind: 'found'; donation: Donation; polls: number }
  | { kind: 'not-found' }
  | { kind: 'error'; message: string };

/**
 * 付款結果頁：付完款綠界導回後端，後端轉到這裡。
 * 狀態一律向後端查，網址上的參數都不採信。
 */
export default function DonationResultPage() {
  const { id = '' } = useParams();
  const [state, setState] = useState<ResultState>({ kind: 'loading' });

  // 第一次讀取；id 改變時重新開始
  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: 'loading' });
    getDonation(id, controller.signal)
      .then((donation) =>
        setState(donation ? { kind: 'found', donation, polls: 0 } : { kind: 'not-found' }),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : '讀取贊助失敗，請重新整理。',
        });
      });
    return () => controller.abort();
  }, [id]);

  // 處理中：等綠界的通知到後端，隔一段時間再查
  const pendingPolls =
    state.kind === 'found' && state.donation.status === 'pending' ? state.polls : null;
  useEffect(() => {
    if (pendingPolls === null || pendingPolls >= MAX_POLLS) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getDonation(id, controller.signal)
        .then((donation) =>
          setState(
            donation ? { kind: 'found', donation, polls: pendingPolls + 1 } : { kind: 'not-found' },
          ),
        )
        // 重查失敗不打斷畫面，算一次並繼續等
        .catch(() => {
          if (controller.signal.aborted) return;
          setState((prev) => (prev.kind === 'found' ? { ...prev, polls: pendingPolls + 1 } : prev));
        });
    }, POLL_INTERVAL_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [id, pendingPolls]);

  return (
    <div className="donate">
      <TopNav />
      <main className="donate__layout">
        <h1>贊助結果</h1>
        <section className="donate__panel donate__result" aria-live="polite">
          <ResultBody state={state} />
        </section>
      </main>
    </div>
  );
}

function ResultBody({ state }: { state: ResultState }) {
  if (state.kind === 'loading') return <p className="donate__result-text">讀取中…</p>;
  if (state.kind === 'error') {
    return <p className="donate__result-text">{state.message}</p>;
  }
  if (state.kind === 'not-found') {
    return (
      <>
        <p className="donate__result-text">找不到這筆贊助。</p>
        <Link to="/donate" className="donate__history-link">
          回到贊助頁
        </Link>
      </>
    );
  }

  const { donation, polls } = state;
  if (donation.status === 'paid') {
    return (
      <>
        <p className="donate__result-text donate__result-text--success">贊助成功，謝謝你！</p>
        <p className="donate__result-amount">NT$ {donation.amount}</p>
        <Link to="/donate/history" className="donate__history-link">
          我的贊助紀錄
        </Link>
      </>
    );
  }
  if (donation.status === 'failed') {
    return (
      <>
        <p className="donate__result-text">付款失敗，沒有扣款。</p>
        <Link to="/donate" className="donate__pay donate__result-retry">
          重新贊助
        </Link>
      </>
    );
  }
  return (
    <>
      <p className="donate__result-text">
        {polls >= MAX_POLLS ? '還在處理中，請稍後到贊助紀錄查看。' : '付款處理中…'}
      </p>
      {polls >= MAX_POLLS && (
        <Link to="/donate/history" className="donate__history-link">
          我的贊助紀錄
        </Link>
      )}
    </>
  );
}
