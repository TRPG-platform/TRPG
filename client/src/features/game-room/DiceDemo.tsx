import { useSearchParams } from 'react-router';
import type { GameRoomPreview } from '../../data';
import DiceTool from '../dice/DiceTool';

export default function RoomDice({ preview }: { preview: GameRoomPreview }) {
  const [params] = useSearchParams();

  return (
    <DiceTool
      skills={preview.stats.skills}
      sampleRolls={preview.rolls}
      enableEffects={preview.room.settings.enableEffects}
      initialView={params.get('diceView')}
    />
  );
}
