import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import ConfirmDialog from '../../components/ConfirmDialog';
import DiceDialog from './DiceDialog';
import DiceHistoryList from './DiceHistoryList';
import DiceRollAnimation from './DiceRollAnimation';
import { findCommandCheck, type SkillOption } from './skillOptions';
import diceLauncher from './dice-launcher.png';
import {
  rollPreviewDice,
  rollPreviewRounds,
  type PreviewDie,
  type PreviewRollRound,
} from './previewDice';
import './DiceTool.css';

export type DiceCheckRequest = {
  kind: 'skill' | 'sanity';
  name: string;
  target: number;
  successLoss: string;
  failureLoss: string;
};
type Roll = {
  id: string;
  value: number | null;
  label: string;
  detail: string;
  result?: { label: string; success: boolean; name: string; target: number };
  breakdown?: string;
  rounds?: readonly PreviewRollRound[];
  hidden: boolean;
};

export type DiceRoll = Roll & { dice: readonly PreviewDie[] };

type SkillEntry = readonly [string, number, string?];

/** 選單選項的值：有技能 id 用 id，沒有（展示用假資料）才用索引。 */
const skillKey = (skill: SkillEntry, index: number) => skill[2] ?? String(index);

/** 指令擲骰的常用指令；CC 用技能名稱判定，成功率從角色卡帶入。 */
const COMMAND_PRESETS = ['1D100', '1D20', '2D6+3', '2 3D6', 'CC 偵察'];

export interface DiceToolProps {
  skills?: readonly SkillEntry[];
  /** 指令擲骰「CC 屬性」可以判定的屬性（不列在技能判定選單）。 */
  attributes?: readonly SkillOption[];
  sampleRolls?: readonly string[];
  enableEffects?: boolean;
  initialView?: string | null;
  requestedCheck?: DiceCheckRequest | null;
  onDismissCheck?: () => void;
  onRoll?: (roll: DiceRoll) => void;
  /** 正式遊戲由伺服器產生骰值；未提供時維持原有預覽模式。 */
  onRemoteRoll?: (expression: string, hidden: boolean, skill?: { id: string; difficulty: 'normal' | 'hard' | 'extreme'; bonusDice: number }) => Promise<DiceRoll>;
  remoteHistory?: readonly string[];
  /** 別人的公開擲骰：房間裡每個人同步播放同一段骰子動畫（dice-roller「Shared roll animation」）。 */
  sharedRoll?: { key: string; roll: DiceRoll; rollerName: string } | null;
  /** 同步動畫播完；onSharedRollEnd 要用 useCallback 固定，否則動畫會重播。 */
  onSharedRollEnd?: () => void;
  /** 有值時暫停擲骰並顯示這段說明，例如「PL1 正在擲骰…」。 */
  lockedMessage?: string;
  /** 在「圖形化擲骰／指令擲骰」旁多一個「擲骰紀錄」分頁（建立角色的筆記本有開，遊戲房預設不開）。 */
  showHistoryTab?: boolean;
  launcherDescriptionId?: string;
}

export default function DiceTool({
  skills = [],
  attributes = [],
  sampleRolls = [],
  enableEffects = true,
  initialView,
  requestedCheck: pending,
  onDismissCheck,
  onRoll,
  onRemoteRoll,
  remoteHistory,
  sharedRoll,
  onSharedRollEnd,
  lockedMessage,
  showHistoryTab = false,
  launcherDescriptionId,
}: DiceToolProps) {
  const [rolls, setRolls] = useState<DiceRoll[]>([]);
  const [animation, setAnimation] = useState<DiceRoll | null>(null);
  const [expression, setExpression] = useState('1D100');
  const [isRolling, setIsRolling] = useState(false);
  const rolling = useRef(false);
  const sample = initialView;
  const [showTool, setShowTool] = useState(
    sample === 'command' || sample === 'normal' || sample === 'skill',
  );
  /** 有值＝正在看別人的擲骰結果（顯示誰擲的，只能關閉）。 */
  const [resultRoller, setResultRoller] = useState<string | null>(null);
  const [result, setResult] = useState<Roll | null>(() => {
    if (sample === 'result')
      return {
        id: 'sample',
        value: 11,
        label: '2D6+3',
        detail: '',
        breakdown: '4 + 4 + 3（修正值）',
        hidden: false,
      };
    if (sample !== 'critical' && sample !== 'fumble') return null;
    const success = sample === 'critical';
    return {
      id: 'sample',
      value: success ? 1 : 100,
      label: 'D100',
      detail: '',
      hidden: false,
      result: { name: '偵查', target: 60, label: success ? '大成功' : '大失敗', success },
    };
  });
  const [mode, setMode] = useState<'visual' | 'command' | 'history'>(
    sample === 'normal' || sample === 'skill' ? 'visual' : 'command',
  );
  const [rollType, setRollType] = useState<'normal' | 'skill'>(
    sample === 'skill' && skills.length ? 'skill' : 'normal',
  );
  const [faces, setFaces] = useState(100);
  const [customFaces, setCustomFaces] = useState(60);
  const [count, setCount] = useState(1);
  const [offset, setOffset] = useState(0);
  const [difficulty, setDifficulty] = useState(1);
  const [selectedSkillKey, setSelectedSkillKey] = useState('');
  const [modifier, setModifier] = useState(0);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState('');
  const history = useRef<HTMLUListElement>(null);
  // 「擲骰紀錄」分頁和「指令擲骰」一樣高：每次顯示指令擲骰時量它的內容高度，紀錄分頁沿用。
  const commandForm = useRef<HTMLFormElement>(null);
  const [commandHeight, setCommandHeight] = useState<number | null>(null);
  // 視窗剛打開時還沒顯示（高度是 0），所以用 ResizeObserver 等它真的有大小再記下來。
  useLayoutEffect(() => {
    const form = commandForm.current;
    if (!showTool || mode !== 'command' || !form) return;
    const observer = new ResizeObserver(() => {
      const height = form.getBoundingClientRect().height;
      if (height > 0) setCommandHeight(height);
    });
    observer.observe(form);
    return () => observer.disconnect();
  }, [showTool, mode]);
  // 用技能 id 記住選擇：角色資料更新後技能順序可能改變（有點數的排前面），用索引會跳到別的技能。
  const skillIndex = Math.max(
    0,
    skills.findIndex((skill, index) => skillKey(skill, index) === selectedSkillKey),
  );
  const [skillName, baseTarget, skillId] = skills[skillIndex] ?? ['', 0];
  const target = Math.floor(baseTarget / difficulty);
  const selectedFaces = faces === 0 ? customFaces : faces;
  const generatedExpression = `${count}D${selectedFaces}${offset === 0 ? '' : offset > 0 ? `+${offset}` : offset}`;
  const isSkillRoll = rollType === 'skill' && Boolean(skillName);
  const command =
    mode === 'command'
      ? expression
      : isSkillRoll
        ? `CC ${target} ${skillName}`
        : generatedExpression;

  const presentRoll = useCallback(
    (roll: DiceRoll) => {
      setResult(roll);
      setResultRoller(null);
      setRolls((previous) => [roll, ...previous]);
      if (history.current) history.current.scrollTop = 0;
      onRoll?.(roll);
    },
    [onRoll],
  );

  // 別人的擲骰播完後，一樣跳出結果視窗，但只能關閉，不能再次擲骰（dice-roller「Shared roll animation」）
  const finishSharedRoll = useCallback(() => {
    if (sharedRoll) {
      setResult(sharedRoll.roll);
      setResultRoller(sharedRoll.rollerName);
    }
    onSharedRollEnd?.();
  }, [sharedRoll, onSharedRollEnd]);
  useEffect(() => {
    // 特效關閉時沒有動畫，直接顯示結果
    if (sharedRoll && !enableEffects) {
      setResult(sharedRoll.roll);
      setResultRoller(sharedRoll.rollerName);
    }
  }, [sharedRoll, enableEffects]);

  const completeAnimation = useCallback(() => {
    if (!animation) return;
    setAnimation(null);
    presentRoll(animation);
  }, [animation, presentRoll]);

  function record(details: Omit<DiceRoll, 'id' | 'hidden'>) {
    const roll = { ...details, id: crypto.randomUUID(), hidden };
    setShowTool(false);
    if (enableEffects) setAnimation(roll);
    else presentRoll(roll);
  }

  function runCheck(name: string, target: number, adjustment: number, check?: DiceCheckRequest) {
    const ones = rollPreviewDice('1d10') % 10;
    const values = Array.from({ length: Math.abs(adjustment) + 1 }, () => {
      const tens = rollPreviewDice('1d10') % 10;
      return tens * 10 + ones || 100;
    });
    const value = adjustment < 0 ? Math.max(...values) : Math.min(...values);
    const success = value <= target;
    let detail = `${name} · 1D100 ≤ ${target} → ${value}`;
    if (check?.kind === 'sanity') {
      const loss = success ? check.successLoss : check.failureLoss;
      detail += ` · SAN −${Math.min(target, Math.max(0, /^\d+$/.test(loss.trim()) ? Number(loss) : rollPreviewDice(loss)))}`;
    }
    let label = success ? '成功' : '失敗';
    if (check?.kind !== 'sanity') {
      if (value === 1) label = '大成功';
      else if (value === 100 || (value >= 96 && target < 50)) label = '大失敗';
      else if (value <= Math.floor(target / 5)) label = '極限成功';
      else if (value <= Math.floor(target / 2)) label = '困難成功';
    }
    record({
      value,
      label: 'D100',
      detail,
      dice: [{ faces: 100, value }],
      result: {
        label,
        name,
        target,
        success: label !== '大失敗' && (success || label === '大成功'),
      },
    });
  }

  async function rollDice(event: FormEvent) {
    event.preventDefault();
    if (rolling.current || lockedMessage) return;
    if (onRemoteRoll) {
      rolling.current = true;
      setIsRolling(true);
      try {
        setError('');
        let skill;
        if (mode === 'visual' && isSkillRoll) {
          if (!skillId) throw new Error('找不到對應的角色技能。');
          skill = { id: skillId, difficulty: difficulty === 5 ? 'extreme' : difficulty === 2 ? 'hard' : 'normal', bonusDice: modifier } as const;
        }
        // 指令擲骰的「CC 技能名稱」：交給伺服器用角色卡的數值判定
        const commandCheck = mode === 'command' ? findCommandCheck(command, skills, attributes) : null;
        if (commandCheck) {
          if (!commandCheck.id) throw new Error('找不到對應的角色技能。');
          skill = { id: commandCheck.id, difficulty: 'normal', bonusDice: 0 } as const;
        }
        const roll = await onRemoteRoll(command, hidden, skill);
        setShowTool(false);
        if (enableEffects) setAnimation(roll);
        else presentRoll(roll);
      } catch (exception) {
        setError(exception instanceof Error ? exception.message : '擲骰失敗，請稍後再試。');
      } finally { rolling.current = false; setIsRolling(false); }
      return;
    }
    try {
      setError('');
      if (mode === 'visual' && rollType === 'skill' && skillName) {
        runCheck(skillName, target, modifier);
        return;
      }
      const check = findCommandCheck(command, skills, attributes);
      if (check) {
        runCheck(check.name, check.target, 0);
        return;
      }
      const { expression: diceExpression, rounds } = rollPreviewRounds(command);
      const first = rounds[0];
      record({
        value: rounds.length === 1 ? first.value : null,
        label: diceExpression,
        detail: `${diceExpression} → ${rounds.map((round) => round.value).join('、')}`,
        dice: rounds.flatMap((round) => round.dice),
        breakdown: first.breakdown,
        rounds,
      });
    } catch (exception) {
      setError((exception as Error).message);
    }
  }

  const modeTabs = (
    <div className="dice-figma__modes" aria-label="擲骰方式">
      <button
        type="button"
        aria-pressed={mode === 'visual'}
        onClick={() => {
          setMode('visual');
          setError('');
        }}
      >
        圖形化擲骰
      </button>
      <button
        type="button"
        aria-pressed={mode === 'command'}
        onClick={() => {
          setMode('command');
          setError('');
        }}
      >
        指令擲骰
      </button>
      {showHistoryTab && (
        <button
          type="button"
          aria-pressed={mode === 'history'}
          onClick={() => {
            setMode('history');
            setError('');
          }}
        >
          擲骰紀錄{rolls.length > 0 && `（${rolls.length}）`}
        </button>
      )}
    </div>
  );

  return (
    <>
      <button
        className="dice-launcher"
        type="button"
        aria-label="開啟擲骰工具"
        aria-describedby={launcherDescriptionId}
        disabled={animation !== null || isRolling || Boolean(lockedMessage)}
        onClick={() => setShowTool(true)}
      >
        <img src={diceLauncher} alt="" draggable={false} />
      </button>
      {showTool && mode === 'history' && (
        <DiceDialog title="擲骰工具" onClose={() => setShowTool(false)}>
          <div
            className="dice-figma__form dice-figma__form--history"
            style={commandHeight === null ? undefined : { blockSize: commandHeight }}
          >
            {modeTabs}
            <DiceHistoryList rolls={rolls} />
          </div>
        </DiceDialog>
      )}
      {showTool && mode !== 'history' && (
        <DiceDialog title="擲骰工具" onClose={() => setShowTool(false)}>
          <form
            className="dice-figma__form"
            ref={mode === 'command' ? commandForm : undefined}
            onSubmit={(event) => { void rollDice(event); }}
          >
            {modeTabs}
            {mode === 'command' ? (
              <>
                <label>
                  輸入擲骰指令
                  <input
                    maxLength={80}
                    value={expression}
                    onChange={(event) => setExpression(event.target.value)}
                    required
                  />
                </label>
                <section aria-label="常用指令">
                  <p>常用指令</p>
                  <div className="dice-figma__chips">
                    {COMMAND_PRESETS.map((preset) => (
                      <button type="button" key={preset} onClick={() => setExpression(preset)}>
                        {preset}
                      </button>
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <>
                <fieldset>
                  <legend>擲骰類型</legend>
                  <label>
                    <input
                      type="radio"
                      name="roll-type"
                      checked={!isSkillRoll}
                      onChange={() => setRollType('normal')}
                    />
                    一般擲骰
                  </label>
                  {skills.length > 0 && (
                    <label>
                      <input
                        type="radio"
                        name="roll-type"
                        checked={isSkillRoll}
                        onChange={() => setRollType('skill')}
                      />
                      技能判定
                    </label>
                  )}
                </fieldset>
                {!isSkillRoll ? (
                  <>
                    <section aria-label="選擇骰子面數">
                      <p>選擇骰子面數</p>
                      <div className="dice-figma__grid">
                        {[4, 6, 8, 10, 12, 20, 100].map((face) => (
                          <button
                            key={face}
                            type="button"
                            aria-pressed={faces === face}
                            aria-label={`D${face}`}
                            data-faces={face}
                            onClick={() => setFaces(face)}
                          >
                            <b>{face}</b>
                            <small>D{face}</small>
                          </button>
                        ))}
                        <button
                          type="button"
                          aria-pressed={faces === 0}
                          data-faces="custom"
                          onClick={() => setFaces(0)}
                        >
                          <b>{customFaces}</b>
                          <small>自訂面數</small>
                        </button>
                      </div>
                    </section>
                    {faces === 0 && (
                      <label>
                        自訂面數
                        <input
                          type="number"
                          value={customFaces}
                          min={2}
                          max={1000}
                          onChange={(event) => setCustomFaces(Number(event.target.value))}
                        />
                      </label>
                    )}
                    <div className="dice-figma__columns">
                      <label>
                        骰子數量
                        <input
                          type="number"
                          value={count}
                          min={1}
                          max={50}
                          onChange={(event) => setCount(Number(event.target.value))}
                        />
                      </label>
                      <label>
                        修正值（加減數值）
                        <input
                          type="number"
                          value={offset}
                          onChange={(event) => setOffset(Number(event.target.value))}
                        />
                      </label>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="dice-figma__columns">
                      <label>
                        判定項目
                        <select
                          value={skills[skillIndex] ? skillKey(skills[skillIndex], skillIndex) : ''}
                          onChange={(event) => setSelectedSkillKey(event.target.value)}
                        >
                          {skills.map((skill, index) => (
                            <option key={skillKey(skill, index)} value={skillKey(skill, index)}>
                              {skill[0]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        技能成功率（%）<output>{baseTarget}</output>
                      </label>
                    </div>
                    <fieldset>
                      <legend>判定難度</legend>
                      {[
                        ['普通', 1],
                        ['困難', 2],
                        ['極限', 5],
                      ].map(([label, divisor]) => (
                        <label key={label}>
                          <input
                            type="radio"
                            name="difficulty"
                            checked={difficulty === divisor}
                            onChange={() => setDifficulty(Number(divisor))}
                          />
                          {label}
                        </label>
                      ))}
                    </fieldset>
                    <label>
                      額外骰子
                      <select
                        value={modifier}
                        onChange={(event) => setModifier(Number(event.target.value))}
                      >
                        <option value={0}>無</option>
                        <option value={1}>獎勵骰 +1</option>
                        <option value={2}>獎勵骰 +2</option>
                        <option value={-1}>懲罰骰 +1</option>
                        <option value={-2}>懲罰骰 +2</option>
                      </select>
                    </label>
                  </>
                )}
              </>
            )}
            <label className="dice-figma__visibility">
              結果可見範圍
              <select
                value={hidden ? 'hidden' : 'open'}
                onChange={(event) => setHidden(event.target.value === 'hidden')}
              >
                <option value="open">公開擲骰</option>
                <option value="hidden">暗骰</option>
              </select>
            </label>
            <div className="dice-figma__command">
              <small>指令預覽</small>
              <code>{command}</code>
            </div>
            {error && (
              <p role="alert" className="dice-controls__error">
                {error}
              </p>
            )}
            <footer className="dice-figma__actions">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setExpression('1D100');
                  setFaces(100);
                  setCustomFaces(60);
                  setCount(1);
                  setOffset(0);
                  setSelectedSkillKey('');
                  setDifficulty(1);
                  setModifier(0);
                  setHidden(false);
                }}
              >
                重設
              </button>
              {lockedMessage && <span role="status">{lockedMessage}</span>}
              <button type="submit" className="dice-figma__primary" disabled={isRolling || Boolean(lockedMessage)}>
                {isRolling ? '擲骰中…' : '開始擲骰'}
              </button>
            </footer>
          </form>
        </DiceDialog>
      )}
      {result && (
        <DiceDialog title={resultRoller ? `${resultRoller} 的擲骰結果` : '擲骰結果'} isWide onClose={() => setResult(null)}>
          <span className="dice-figma__tag">{result.result ? '技能判定' : '一般擲骰'}</span>
          <div className="dice-figma__result">
            <div>
              <small>
                {result.result ? `CC ${result.result.target} ${result.result.name}` : result.label}
              </small>
              <strong>
                {result.value === null
                  ? `${result.rounds?.length ?? 0} 次擲骰`
                  : String(result.value).padStart(result.result ? 2 : 1, '0')}
              </strong>
            </div>
            {result.result && (
              <b
                className={
                  result.result.success
                    ? 'dice-figma__grade'
                    : 'dice-figma__grade dice-figma__grade--failure'
                }
              >
                {result.result.label}
              </b>
            )}
          </div>
          {result.rounds && result.rounds.length > 1 ? (
            <section className="dice-figma__round-summary" aria-label="骰值">
              <h3>骰值</h3>
              <ol className="dice-figma__rounds" tabIndex={0} aria-label="各次擲骰結果">
                {result.rounds.map((round, index) => (
                  <li key={index}>
                    <span>第 {index + 1} 次</span>
                    <span>[{round.breakdown}]</span>
                    <strong>= {round.value}</strong>
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <dl className="dice-figma__details">
              {result.result ? (
                <>
                  <div>
                    <dt>判定項目</dt>
                    <dd>{result.result.name}</dd>
                  </div>
                  <div>
                    <dt>判定目標</dt>
                    <dd>{result.result.target}%</dd>
                  </div>
                  <div>
                    <dt>結果</dt>
                    <dd>{result.result.label}</dd>
                  </div>
                </>
              ) : (
                <div>
                  <dt>骰值</dt>
                  <dd>{result.breakdown}</dd>
                </div>
              )}
            </dl>
          )}
          {!resultRoller && (
            <footer className="dice-figma__actions">
              <button
                type="button"
                className="dice-figma__primary"
                onClick={() => {
                  setResult(null);
                  setShowTool(true);
                }}
              >
                再次擲骰
              </button>
            </footer>
          )}
        </DiceDialog>
      )}
      <h3>擲骰紀錄</h3>
      <ul
        className="dice-tool__history"
        ref={history}
        tabIndex={0}
        aria-label="擲骰紀錄"
        aria-live="polite"
      >
        {(remoteHistory ? [] : rolls).map((roll) => (
          <li key={roll.id}>
            {roll.hidden && '暗骰 · '}
            {roll.rounds?.length ?? 1} 次 · {roll.detail}{' '}
            {roll.result && (
              <span
                className={`dice-result dice-result--${roll.result.success ? 'success' : 'failure'}`}
              >
                {roll.result.label}
              </span>
            )}
          </li>
        ))}
        {(remoteHistory ?? sampleRolls).map((roll, index) => {
          if (!/(成功|失敗)$/.test(roll)) return <li key={index}>{roll}</li>;
          const result = roll.endsWith('成功') ? '成功' : '失敗';
          return (
            <li key={index}>
              {roll.slice(0, -2)}
              <span
                className={`dice-result dice-result--${result === '成功' ? 'success' : 'failure'}`}
              >
                {result}
              </span>
            </li>
          );
        })}
      </ul>
      {pending && !showTool && !result && !animation && (
        <ConfirmDialog
          title={`請進行${pending.kind === 'sanity' ? '理智' : ` ${pending.name} `}檢定`}
          confirmLabel="擲骰"
          onCancel={() => onDismissCheck?.()}
          onConfirm={() => {
            runCheck(pending.name, pending.target, 0, pending);
            onDismissCheck?.();
          }}
        >
          GM 要求你進行檢定，目標值 {pending.target}。
        </ConfirmDialog>
      )}
      {!animation && sharedRoll && enableEffects && onSharedRollEnd &&
        createPortal(
          <DiceRollAnimation
            key={sharedRoll.key}
            die={sharedRoll.roll.dice[0]}
            count={sharedRoll.roll.rounds?.[0].dice.length ?? sharedRoll.roll.dice.length}
            onComplete={finishSharedRoll}
          />,
          document.body,
        )}
      {animation &&
        createPortal(
          <DiceRollAnimation
            key={animation.id}
            die={animation.dice[0]}
            count={animation.rounds?.[0].dice.length ?? animation.dice.length}
            onComplete={completeAnimation}
          />,
          document.body,
        )}
    </>
  );
}
