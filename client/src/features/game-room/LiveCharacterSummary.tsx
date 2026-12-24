import { useEffect, useState } from 'react';
import type { CharacterSummary } from '@takoyaki/shared';
import InfoDialog from '../../components/InfoDialog';
import { loadRoomCharacterSummary } from '../../data/roomState';

export default function LiveCharacterSummary({ code, userId, onClose }: { code: string; userId: string; onClose: () => void }) {
  const [summary, setSummary] = useState<CharacterSummary | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    loadRoomCharacterSummary(code, userId, controller.signal).then(setSummary)
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [code, userId]);
  return <InfoDialog title="角色簡介" onClose={onClose}>
    {error ? <p role="alert">無法讀取角色簡介。</p> : !summary ? <p role="status">讀取中…</p> : <div className="game-room__summary">
      <div className="game-room__summary-head">
        {summary.portraitUrl
          ? <img className="game-room__summary-portrait" src={summary.portraitUrl} alt="" />
          : <span className="game-room__summary-portrait" aria-hidden="true" />}
        <div className="game-room__summary-identity">
          <div className="game-room__summary-name">
            <span className="game-room__role">PL</span>
            <h3>{summary.name}</h3>
          </div>
          <p className="game-room__summary-occupation">{summary.occupation}</p>
          <p className="game-room__summary-stats">
            <span>HP {summary.hp.current}/{summary.hp.max}</span>
            <span>SAN {summary.san.current}/{summary.san.max}</span>
          </p>
        </div>
      </div>
      <section className="game-room__summary-intro">
        <h4>簡介</h4>
        <p>{summary.excerpt || '目前沒有簡介。'}</p>
      </section>
    </div>}
  </InfoDialog>;
}
