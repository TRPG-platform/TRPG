import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deriveSheet, normalizeRuleData, type Character } from '@takoyaki/shared';
import { isRoomDice, listRoomDice, mergeRoomDice, rollRoomDiceBatch, rollRoomSkill, type RoomDiceDisplay } from '../../data/roomDice';
import { joinRoomSocket } from '../../data/roomSocket';
import { loadRoomCharacter, speakerDisplayName, type RoomStateSnapshot } from '../../data/roomState';
import DiceTool, { type DiceRoll, type DiceToolProps } from '../dice/DiceTool';
import {
  parseRemoteCommand, remoteAdjustmentText, toRemoteDiceRoll, toRemoteSkillRoll, toSharedRoll, visibleRollsDuringAnimation, type SharedDicePayload,
} from '../dice/remoteDice';
import { attributeOptions, skillOptions } from '../dice/skillOptions';

/** 特效關閉時不播動畫，但一樣鎖住這麼久，跟伺服器的 DICE_BUSY_MS（3 秒）內大致對齊。 */
const SHARED_LOCK_WITHOUT_EFFECTS_MS = 2200;

/** 僅供本機測試；骰值由後端產生與儲存。 */
export default function LiveRoomDice({ code, state }: { code: string; state: RoomStateSnapshot }) {
  const [rolls, setRolls] = useState<RoomDiceDisplay[]>([]);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [character, setCharacter] = useState<Character | null>(null);
  const characterId = state.members.find((member) => member.userId === state.currentUserId)?.characterId;
  const { currentUserId, version } = state;
  useEffect(() => {
    if (!characterId) { setCharacter(null); return; }
    const controller = new AbortController();
    loadRoomCharacter(code, currentUserId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setCharacter(result);
    }).catch(() => {
      if (!controller.signal.aborted) setCharacter(null);
    });
    return () => controller.abort();
  }, [code, currentUserId, characterId, version]);

  const ruleData = character && character.id === characterId ? normalizeRuleData(character.ruleData) : null;
  const sheet = ruleData && character ? deriveSheet(ruleData, character.occupation) : null;
  const skills = ruleData && sheet ? skillOptions(sheet, ruleData.skills) : [];
  const attributes = ruleData && sheet ? attributeOptions(sheet, ruleData) : [];
  const requestNumber = useRef(0);
  const pendingAnimation = useRef(false);
  const visibleOwnIds = useRef(new Set<string>());
  const latestRolls = useRef<RoomDiceDisplay[]>([]);
  /** 目前知道的全部擲骰（讀取的加上推送來的）；畫面上的 rolls 是從這裡過濾出來的 */
  const allRolls = useRef<RoomDiceDisplay[]>([]);
  /** 讀取途中推送來的擲骰；讀取結果可能還沒有它們，回來後要補上 */
  const receivedWhileLoading = useRef<RoomDiceDisplay[]>([]);
  // 別人的公開擲骰：同步播放動畫，播完前不能擲（dice-roller「Shared roll animation」）
  const sharedQueue = useRef<SharedDicePayload[]>([]);
  const [shared, setShared] = useState<{ key: string; roll: DiceRoll; rollerId: string } | null>(null);
  /** 動畫播完前，先不把這次的結果放進擲骰紀錄，免得點數比骰子先出現。 */
  const sharedIds = useRef(new Set<string>());
  const { enableEffects } = state.room.settings;
  /** 用目前知道的擲骰更新畫面：自己的動畫和別人的同步動畫播完前，先不顯示那幾筆結果 */
  const show = useCallback(() => {
    const visible = visibleRollsDuringAnimation(allRolls.current, currentUserId, pendingAnimation.current, visibleOwnIds.current)
      .filter((roll) => !sharedIds.current.has(roll.id));
    latestRolls.current = visible;
    setRolls(visible);
  }, [currentUserId]);
  /** 整份重新讀取：只在進房、連上、重新連上，或網路恢復／切回分頁時（斷線期間的擲骰不會補送） */
  const refresh = useCallback(async () => {
    const sequence = ++requestNumber.current;
    receivedWhileLoading.current = [];
    try {
      const result = await listRoomDice(code);
      if (requestNumber.current === sequence) {
        allRolls.current = mergeRoomDice(result, receivedWhileLoading.current);
        show();
        setError('');
      }
    } catch (reason) {
      if (requestNumber.current === sequence) setError(reason instanceof Error ? reason.message : '讀取擲骰紀錄失敗。');
    }
  }, [code, show]);

  const endShared = useCallback(() => {
    setShared(null);
    sharedIds.current = new Set();
    show();
  }, [show]);
  useEffect(() => {
    if (!shared || enableEffects) return;
    const timer = window.setTimeout(endShared, SHARED_LOCK_WITHOUT_EFFECTS_MS);
    return () => window.clearTimeout(timer);
  }, [shared, enableEffects, endShared]);

  useEffect(() => {
    void refresh();
    // 和房間狀態、聊天共用同一條連線（#259）
    const room = joinRoomSocket(code);
    let refreshTimer: number | undefined;
    room.on('connect', () => { setConnected(true); void refresh(); });
    room.on('disconnect', () => setConnected(false));
    // 網路恢復或切回分頁：補抓這段時間可能漏掉的擲骰
    room.on('resync', () => { void refresh(); });
    room.on('connect_error', () => setConnected(false));
    room.on('room.event', (event: { type?: string; payload?: SharedDicePayload }) => {
      if (event.type !== 'dice.rolled') return;
      const payload = event.payload;
      // 推送的內容伺服器已經依每個人過濾過（暗骰），直接放進紀錄，不用重新讀取
      if (isRoomDice(payload)) {
        allRolls.current = mergeRoomDice(allRolls.current, [payload]);
        receivedWhileLoading.current.push(payload);
      }
      // 暗骰不給別人看，也不鎖別人；GM 收到的暗骰也一樣不播
      if (payload && payload.rollerId !== currentUserId && !payload.isHidden) sharedQueue.current.push(payload);
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        const rows = sharedQueue.current;
        sharedQueue.current = [];
        const roll = toSharedRoll(rows);
        if (roll) {
          sharedIds.current = new Set(rows.map((row) => row.id));
          setShared({ key: roll.id, roll, rollerId: rows[0].rollerId });
        }
        show();
      }, 75);
    });
    return () => { window.clearTimeout(refreshTimer); requestNumber.current += 1; room.release(); };
  }, [code, refresh, show, currentUserId]);

  const submit: NonNullable<DiceToolProps['onRemoteRoll']> = async (expression, hidden, skill) => {
    if (!connected) throw new Error('連線中斷，請稍後再試。');
    visibleOwnIds.current = new Set(latestRolls.current.filter((roll) => roll.rollerId === state.currentUserId).map((roll) => roll.id));
    pendingAnimation.current = true;
    try {
      if (skill) {
        return toRemoteSkillRoll(await rollRoomSkill(code, skill.id, hidden, skill));
      }
      const parsed = parseRemoteCommand(expression);
      const result = await rollRoomDiceBatch(code, parsed.expression, parsed.rounds, hidden);
      return toRemoteDiceRoll(result, parsed.expression, hidden);
    } catch (reason) {
      pendingAnimation.current = false;
      show();
      throw reason;
    }
  };

  const sharedName = shared && speakerDisplayName(state, shared.rollerId);
  const lockedMessage = sharedName ? `${sharedName} 正在擲骰…` : undefined;
  // 物件要固定，不然每次重繪都會讓動畫重播
  const sharedRoll = useMemo(
    () => (shared && sharedName ? { key: shared.key, roll: shared.roll, rollerName: sharedName } : null),
    [shared, sharedName],
  );

  const groups: RoomDiceDisplay[][] = [];
  const byBatch = new Map<string, RoomDiceDisplay[]>();
  for (const roll of rolls) {
    const detail = roll.detail as { batchId?: unknown; batchIndex?: unknown } | null;
    const batchId = typeof detail?.batchId === 'string' ? detail.batchId : null;
    let group = batchId ? byBatch.get(batchId) : undefined;
    if (!group) { group = []; groups.push(group); if (batchId) byBatch.set(batchId, group); }
    group.push(roll);
  }

  const history = groups.map((group) => {
    const index = (roll: RoomDiceDisplay) => (roll.detail as { batchIndex?: number } | null)?.batchIndex ?? 0;
    const ordered = [...group].sort((a, b) => index(a) - index(b));
    const roll = ordered[0];
    const name = speakerDisplayName(state, roll.rollerId);
    if (roll.isHidden && roll.total === null) return `${name}：暗骰（結果隱藏）`;
    const count = (roll.detail as { batchCount?: number } | null)?.batchCount ?? 1;
    const skill = roll.skillName ? `${roll.skillName} ≤ ${roll.target} ` : '';
    const result = roll.resultLabel ? ` ${roll.resultLabel}` : '';
    return `${name}：${roll.isHidden ? '暗骰 · ' : ''}${count} 次 · ${skill}${roll.expression ?? '檢定'} → ${ordered.map((item) => item.total ?? '—').join('、')}${result}${remoteAdjustmentText(roll)}`;
  });

  return <section className="game-room__panel game-room__dice" aria-labelledby="dice-title">
    <h2 id="dice-title">擲骰</h2>
    <div className="game-room__panel-body">
      <DiceTool skills={skills} attributes={attributes} enableEffects={enableEffects} onRemoteRoll={submit} remoteHistory={history}
        sharedRoll={sharedRoll} onSharedRollEnd={endShared} lockedMessage={lockedMessage}
        onRoll={() => { pendingAnimation.current = false; show(); }} />
      {!connected && <p role="status">重新連線中，暫停擲骰。</p>}
      {lockedMessage && <p role="status">{lockedMessage}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>;
}
