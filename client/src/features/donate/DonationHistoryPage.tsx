import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Donation } from '@takoyaki/shared';
import TopNav from '../../components/TopNav';
import { listDonations } from '../../data/donations';
import './DonatePage.css';

type HistoryState =
  | { kind: 'loading' }
  | { kind: 'loaded'; donations: Donation[] }
  | { kind: 'error'; message: string };

/** 「2026-12-12」：用使用者所在時區的日期（和帳號設定的加入日期一樣） */
function formatPaidDate(iso: string) {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * 贊助紀錄頁（donation-payment「Donation history」）。
 * 只列自己付款成功的贊助，付款時間新到舊，順序以後端回傳為準。
 */
export default function DonationHistoryPage() {
  const [state, setState] = useState<HistoryState>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    listDonations(controller.signal)
      .then((donations) => setState({ kind: 'loaded', donations }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : '讀取贊助紀錄失敗，請重新整理。',
        });
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="donate">
      <TopNav />
      <main className="donate__layout">
        <h1>我的贊助紀錄</h1>
        <section
          className="donate__panel donate__result donate__history"
          aria-busy={state.kind === 'loading'}
        >
          <HistoryBody state={state} />
          <Link to="/donate" className="donate__history-link">
            回到贊助頁
          </Link>
        </section>
      </main>
    </div>
  );
}

function HistoryBody({ state }: { state: HistoryState }) {
  if (state.kind === 'loading') return <p className="donate__history-empty">讀取中…</p>;
  if (state.kind === 'error') return <p className="donate__history-empty">{state.message}</p>;
  if (state.donations.length === 0) {
    return <p className="donate__history-empty">還沒有贊助紀錄。</p>;
  }
  return (
    <ul className="donate__history-list">
      {state.donations.map((donation) => (
        <li key={donation.id} className="donate__history-item">
          <time dateTime={donation.paidAt ?? donation.createdAt}>
            {formatPaidDate(donation.paidAt ?? donation.createdAt)}
          </time>
          <span className="donate__history-amount">NT$ {donation.amount}</span>
        </li>
      ))}
    </ul>
  );
}
