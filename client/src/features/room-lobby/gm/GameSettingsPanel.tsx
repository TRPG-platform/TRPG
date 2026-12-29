import { useId } from 'react';
import type { RoomLobbyState } from '../../../data/roomLobby';
import RuleSelect from './RuleSelect';
import SettingSwitch from './SettingSwitch';
import './GameSettingsPanel.css';

// GM 的跑團設定面板（room-lobby「GM game settings」）：規則下拉選單和三個開關。
// 「開放密語頻道（GM→指定玩家）」拿掉：GM 要不要私訊玩家自己決定就好，allowGmToPlayerWhispers 維持預設值（開）。
// 「禁止PL上傳素材」改成「玩家畫面特效」（settings.enableEffects，SAN 值畫面特效，遊戲房 atmosphere-effects 的「特效」開關，預設開）。
// 規格（room-lobby）原本列的是禁止PL上傳素材，待組員確認；disallowPlayerUploads 不在大廳顯示，維持預設值。
// 開關由 GmRoomLobbyPage 送到伺服器（PATCH /api/v1/rooms/:roomCode/settings），畫面跟著房間即時狀態更新。

type RoomSettings = RoomLobbyState['room']['settings'];

const RULE_OPTIONS = ['CoC 7e', 'CoC 6e', 'CoC 5e'] as const;

const SWITCHES: { key: keyof RoomSettings; label: string }[] = [
  { key: 'disallowExistingCharacters', label: '禁止玩家使用既有角色' },
  { key: 'enableEffects', label: '玩家畫面特效' },
  { key: 'allowPlayerToPlayerWhispers', label: '玩家互相私訊' },
];

interface GameSettingsPanelProps {
  ruleSystem: string;
  settings: RoomSettings;
  canChangeRule?: boolean;
  isDisconnected?: boolean;
  onRuleSystemChange: (ruleSystem: string) => void;
  onSettingChange: (key: keyof RoomSettings, value: boolean) => void;
}

export default function GameSettingsPanel({
  ruleSystem,
  settings,
  canChangeRule = true,
  isDisconnected = false,
  onRuleSystemChange,
  onSettingChange,
}: GameSettingsPanelProps) {
  const ruleLabelId = useId();

  return (
    <section className="game-settings" aria-labelledby="game-settings-title">
      <h2 id="game-settings-title" className="game-settings__title">
        跑團設定
      </h2>

      <div className="game-settings__rule">
        <span id={ruleLabelId} className="game-settings__label">
          使用規則
        </span>
        <RuleSelect
          labelId={ruleLabelId}
          value={ruleSystem}
          options={RULE_OPTIONS}
          disabled={!canChangeRule}
          onChange={onRuleSystemChange}
        />
      </div>

      <div className="game-settings__switches">
        {SWITCHES.map(({ key, label }) => (
          <SettingSwitch
            key={key}
            label={label}
            isChecked={settings[key] ?? false}
            onChange={isDisconnected ? undefined : (value) => onSettingChange(key, value)}
          />
        ))}
      </div>
    </section>
  );
}
