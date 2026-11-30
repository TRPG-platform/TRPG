import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { GameRoomPreview } from '../../data';
import DiceTool, { type DiceCheckRequest } from '../dice/DiceTool';
import { checkStorageKey } from './checkStorage';

export default function RoomDice({
  preview,
  role,
}: {
  preview: GameRoomPreview;
  role: 'gm' | 'pl';
}) {
  const [params] = useSearchParams();
  const key = checkStorageKey(preview.room.roomCode, preview.character.name);
  const [pending, setPending] = useState<DiceCheckRequest | null>(null);

  useEffect(() => {
    if (role !== 'pl') return;
    function readRequest() {
      const stored = localStorage.getItem(key);
      setPending(stored ? (JSON.parse(stored) as DiceCheckRequest) : null);
    }
    function receive(event: StorageEvent) {
      if (event.key === key) readRequest();
    }
    readRequest();
    window.addEventListener('storage', receive);
    return () => window.removeEventListener('storage', receive);
  }, [key, role]);

  return (
    <DiceTool
      skills={preview.stats.skills}
      sampleRolls={preview.rolls}
      enableEffects={preview.room.settings.enableEffects}
      initialView={params.get('diceView')}
      requestedCheck={role === 'pl' ? pending : null}
      onDismissCheck={() => {
        localStorage.removeItem(key);
        setPending(null);
      }}
    />
  );
}
