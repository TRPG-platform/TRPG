import { ALL_SKILLS, type DerivedSheet } from '@takoyaki/shared';
import { useId, useMemo } from 'react';
import DiceTool from '../dice/DiceTool';
import './CharacterCreationDice.css';

export interface CharacterCreationDiceProps {
  derived?: DerivedSheet | null;
}

export default function CharacterCreationDice({ derived }: CharacterCreationDiceProps) {
  const tooltipId = useId();
  const skills = useMemo(
    () =>
      derived
        ? ALL_SKILLS.map((skill) => [skill.name, derived.skills[skill.id]?.final ?? 0] as const)
        : [],
    [derived],
  );

  return (
    <div className="character-creation-dice">
      <DiceTool skills={skills} showHistoryTab launcherDescriptionId={tooltipId} />
      <span className="character-creation-dice__tooltip" role="tooltip" id={tooltipId}>
        點擊開啟擲骰工具
      </span>
    </div>
  );
}
