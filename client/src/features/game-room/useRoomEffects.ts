import { useEffect, useRef, useState } from 'react';

interface PlayerState {
  id: string;
  hp?: string;
  san?: string;
}

export function useRoomEffects(
  players: readonly PlayerState[],
  me: string,
  isGm: boolean,
  enabled: boolean,
) {
  const ownPlayer = players.find((player) => player.id === me);
  const previousPlayers = useRef(players);
  const damageSequence = useRef(0);
  const [damage, setDamage] = useState<{ id: number; amounts: Record<string, number> } | null>(
    null,
  );
  const previousSan = useRef(ownPlayer?.san);
  const sanSequence = useRef(0);
  const [sanShock, setSanShock] = useState<number | null>(null);

  useEffect(() => {
    const before = previousPlayers.current;
    previousPlayers.current = players;
    if (!enabled) {
      setDamage(null);
      return;
    }
    const amounts: Record<string, number> = {};
    for (const player of players) {
      if (!isGm && player.id !== me) continue;
      const previous = before.find(({ id }) => id === player.id);
      if (!previous?.hp || !player.hp) continue;
      const loss = Number(previous.hp.split('/')[0]) - Number(player.hp.split('/')[0]);
      if (loss > 0) amounts[player.id] = loss;
    }
    if (Object.keys(amounts).length) {
      damageSequence.current += 1;
      setDamage({ id: damageSequence.current, amounts });
    }
  }, [players, enabled, isGm, me]);

  useEffect(() => {
    const previous = previousSan.current;
    previousSan.current = ownPlayer?.san;
    if (isGm || !enabled || !previous || !ownPlayer?.san) {
      setSanShock(null);
      return;
    }
    const before = Number(previous.split('/')[0]);
    const current = Number(ownPlayer.san.split('/')[0]);
    if (current < before) {
      sanSequence.current += 1;
      setSanShock(sanSequence.current);
    }
  }, [ownPlayer, isGm, enabled]);

  useEffect(() => {
    if (!sanShock) return;
    const timer = window.setTimeout(() => setSanShock(null), 320);
    return () => window.clearTimeout(timer);
  }, [sanShock]);

  useEffect(() => {
    if (!damage) return;
    const timer = window.setTimeout(() => setDamage(null), 850);
    return () => window.clearTimeout(timer);
  }, [damage]);
  const ownDamage = !isGm && enabled ? damage?.amounts[me] : undefined;
  return { damage, sanShock, ownDamage };
}
