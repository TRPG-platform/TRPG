import { useCallback, useEffect, useRef, useState } from 'react';
import { ALL_SKILLS, deriveSheet, normalizeRuleData, type Character } from '@takoyaki/shared';
import { io } from 'socket.io-client';
import { listRoomDice, rollRoomDiceBatch, rollRoomSkill, type RoomDiceDisplay } from '../../data/roomDice';
import { DELETED_USER_NAME, loadRoomCharacter, type RoomStateSnapshot } from '../../data/roomState';
import DiceTool, { type DiceToolProps } from '../dice/DiceTool';
import { parseRemoteCommand, toRemoteDiceRoll, toRemoteSkillRoll, visibleRollsDuringAnimation } from '../dice/remoteDice';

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

  const sheet = character && character.id === characterId
    ? deriveSheet(normalizeRuleData(character.ruleData), character.occupation)
    : null;
  const skills = sheet ? ALL_SKILLS.map((skill) => [skill.name, sheet.skills[skill.id].final, skill.id] as const) : [];
  const requestNumber = useRef(0);
  const pendingAnimation = useRef(false);
  const visibleOwnIds = useRef(new Set<string>());
  const latestRolls = useRef<RoomDiceDisplay[]>([]);
  const refresh = useCallback(async () => {
    const sequence = ++requestNumber.current;
    try {
      const result = await listRoomDice(code);
      if (requestNumber.current === sequence) {
        const visible = visibleRollsDuringAnimation(result, state.currentUserId, pendingAnimation.current, visibleOwnIds.current);
        latestRolls.current = visible;
        setRolls(visible);
        setError('');
      }
    } catch (reason) {
      if (requestNumber.current === sequence) setError(reason instanceof Error ? reason.message : '讀取擲骰紀錄失敗。');
    }
  }, [code, state.currentUserId]);

  useEffect(() => {
    void refresh();
    const socket = io({ auth: { roomCode: code } });
    let refreshTimer: number | undefined;
    socket.on('connect', () => { setConnected(true); void refresh(); });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => setConnected(false));
    socket.on('room.event', (event: { type?: string }) => {
      if (event.type !== 'dice.rolled') return;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => { void refresh(); }, 75);
    });
    return () => { window.clearTimeout(refreshTimer); requestNumber.current += 1; socket.disconnect(); };
  }, [code, refresh]);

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
      void refresh();
      throw reason;
    }
  };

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
    const name = state.members.find((member) => member.userId === roll.rollerId)?.displayName ?? DELETED_USER_NAME;
    if (roll.isHidden && roll.total === null) return `${name}：暗骰（結果隱藏）`;
    const count = (roll.detail as { batchCount?: number } | null)?.batchCount ?? 1;
    const skill = roll.skillName ? `${roll.skillName} ≤ ${roll.target} ` : '';
    const result = roll.resultLabel ? ` ${roll.resultLabel}` : '';
    return `${name}：${roll.isHidden ? '暗骰 · ' : ''}${count} 次 · ${skill}${roll.expression ?? '檢定'} → ${ordered.map((item) => item.total ?? '—').join('、')}${result}`;
  });

  return <section className="game-room__panel game-room__dice" aria-labelledby="dice-title">
    <h2 id="dice-title">擲骰</h2>
    <div className="game-room__panel-body">
      <DiceTool skills={skills} enableEffects={state.room.settings.enableEffects} onRemoteRoll={submit} remoteHistory={history}
        onRoll={() => { pendingAnimation.current = false; void refresh(); }} />
      {!connected && <p role="status">重新連線中，暫停擲骰。</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>;
}
