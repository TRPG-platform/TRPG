import { type DerivedSheet, type SkillInput } from '@takoyaki/shared';
import { useId, useMemo } from 'react';
import DiceTool from '../dice/DiceTool';
import { skillOptions } from '../dice/skillOptions';
import './CharacterCreationDice.css';

export interface CharacterCreationDiceProps {
  derived?: DerivedSheet | null;
  /** 角色卡填的技能點數與自訂名稱，用來排序和顯示自訂技能名稱。 */
  skillInputs?: readonly SkillInput[];
}

export default function CharacterCreationDice({
  derived,
  skillInputs,
}: CharacterCreationDiceProps) {
  const tooltipId = useId();
  const skills = useMemo(
    () => (derived ? skillOptions(derived, skillInputs) : []),
    [derived, skillInputs],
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
