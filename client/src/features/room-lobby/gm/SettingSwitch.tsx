import { useId } from 'react';
import './SettingSwitch.css';

// 跑團設定的開關（設計稿 p1_x_23_Component16.png）。用 role="switch"，螢幕閱讀器會念出開或關。

interface SettingSwitchProps {
  label: string;
  isChecked: boolean;
  onChange?: (isChecked: boolean) => void;
}

export default function SettingSwitch({ label, isChecked, onChange }: SettingSwitchProps) {
  const labelId = useId();
  // 括號部分（例如「（GM→指定玩家）」）另外包起來，窄欄時可以整段換到下一行
  const bracketAt = label.indexOf('（');
  const mainText = bracketAt > 0 ? label.slice(0, bracketAt) : label;
  const bracketText = bracketAt > 0 ? label.slice(bracketAt) : '';

  return (
    <div className="setting-switch">
      <span id={labelId} className="setting-switch__label">
        {mainText}
        {bracketText && <span className="setting-switch__bracket">{bracketText}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={isChecked}
        aria-labelledby={labelId}
        className="setting-switch__track"
        disabled={!onChange}
        onClick={() => onChange?.(!isChecked)}
      >
        <span className="setting-switch__knob" />
      </button>
    </div>
  );
}
