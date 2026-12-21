import { type DerivedSheet, type PercentileRuleData } from '@takoyaki/shared';
import { useId, useMemo } from 'react';
import DiceTool from '../dice/DiceTool';
import { attributeOptions, skillOptions } from '../dice/skillOptions';
import './CharacterCreationDice.css';

export interface CharacterCreationDiceProps {
  derived?: DerivedSheet | null;
  /** 正在填寫的角色卡：技能點數與自訂名稱用來排序選單，幸運值給指令「CC 幸運」用。 */
  ruleData?: PercentileRuleData | null;
}

export default function CharacterCreationDice({ derived, ruleData }: CharacterCreationDiceProps) {
  const tooltipId = useId();
  const skills = useMemo(
    () => (derived ? skillOptions(derived, ruleData?.skills) : []),
    [derived, ruleData],
  );
  const attributes = useMemo(
    () => (derived && ruleData ? attributeOptions(derived, ruleData) : []),
    [derived, ruleData],
  );

  return (
    <div className="character-creation-dice">
      <DiceTool
        skills={skills}
        attributes={attributes}
        showHistoryTab
        launcherDescriptionId={tooltipId}
      />
      <span className="character-creation-dice__tooltip" role="tooltip" id={tooltipId}>
        點擊開啟擲骰工具
      </span>
    </div>
  );
}
