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
    {error ? <p role="alert">無法讀取角色簡介。</p> : !summary ? <p role="status">讀取中…</p> : <div>
      {summary.portraitUrl && <img className="game-room__avatar" src={summary.portraitUrl} alt="" />}
      <h3>{summary.name}</h3><p>{summary.occupation}</p>
      <p>HP {summary.hp.current}/{summary.hp.max} · SAN {summary.san.current}/{summary.san.max}</p>
      <p>{summary.excerpt || '目前沒有簡介。'}</p>
    </div>}
  </InfoDialog>;
}
