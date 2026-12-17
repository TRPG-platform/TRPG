import type { Script, ScriptApiSummary } from '@takoyaki/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

import { startPlaySettings } from '../../data/roomWhispers';
import {
  getRoomLobby,
  isMockData,
  kickPlayer,
  lobbyFromSnapshot,
  mockReadyNextPlayer,
  setRoomAnnouncement,
  setRoomGuide,
  setRoomScript,
  type LobbyAnnouncement,
  type LobbyGuide,
  type RoomLobbyState,
} from '../../data/roomLobby';
import { createRoom, startRoom, subscribeRoomState, updateRoomSettings } from '../../data/roomState';
import GuideDialog from './components/GuideDialog';
import LobbyNotice from './components/LobbyNotice';

import PlayerList from './components/PlayerList';
import ReadyStatusBar from './components/ReadyStatusBar';
import RoomLobbyHeader from './components/RoomLobbyHeader';
import RoomLobbyLayout from './components/RoomLobbyLayout';
import ScriptInfoPanel from './components/ScriptInfoPanel';
import ScriptPreviewDialog from './components/ScriptPreviewDialog';
import GameSettingsPanel from './gm/GameSettingsPanel';
import AnnouncementEditDialog from './gm/AnnouncementEditDialog';
import GmToolsPanel from './gm/GmToolsPanel';
import StartGameButton from './gm/StartGameButton';
import KickPlayerDialog from './gm/KickPlayerDialog';
import ScriptPickerDialog from './gm/ScriptPickerDialog';
import { getLobbyStats } from './lobbyStats';
import './GmRoomLobbyPage.css';

// GM 房間大廳（room-lobby，設計稿 p1_TV-06.png）。
// api 模式讀寫 /api/v1/rooms/:roomCode，並訂閱房間即時狀態；房間開始後自動進入遊戲房。
// mock 模式只改本地狀態，開始跑團直接進 GM 遊戲房預覽。
// 試做：房間剛建立時還沒有劇本，GM 在左欄選劇本；沒選劇本不能開始跑團。
// 右欄上方是佈告欄（GM 公告），按編輯鍵在彈出視窗編輯；開始跑團按鈕在底部狀態列（和 PL 的準備按鈕同位置）。

type RoomSettings = RoomLobbyState['room']['settings'];

interface GmRoomLobbyPageProps {
  roomCode: string;
}

export default function GmRoomLobbyPage({ roomCode }: GmRoomLobbyPageProps) {
  const isDraft = !isMockData && !roomCode;
  const [params] = useSearchParams();
  const isPublicDraft = isDraft && params.get('public') === '1';
  const [scheduledAt, setScheduledAt] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const creating = useRef(false);
  const [lobby, setLobby] = useState<RoomLobbyState | null>(() => isDraft ? {
    room: {
      id: '', roomCode: '', gmId: '', scriptId: null, ruleSystem: 'CoC 7e', maxPlayers: 4,
      scheduledAt: null, status: 'waiting', members: [],
      settings: {
        disallowExistingCharacters: false, disallowPlayerUploads: true, enableEffects: true,
        allowGmToPlayerWhispers: true, allowPlayerToPlayerWhispers: true,
      },
    },
    script: null, currentUserId: '', announcement: null, guide: null, ruleName: 'Call of Cthulhu', playStyle: '—',
  } : null);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [isPickingScript, setIsPickingScript] = useState(false);
  const [isPreviewingScript, setIsPreviewingScript] = useState(false);
  const [isEditingAnnouncement, setIsEditingAnnouncement] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [kickTarget, setKickTarget] = useState<{ userId: string; name: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  const navigate = useNavigate();

  useEffect(() => {
    if (isDraft) return;
    const controller = new AbortController();
    if (!isMockData) {
      const stop = subscribeRoomState(roomCode, (state) => {
        setLobby(lobbyFromSnapshot(state));
        if (state.room.status === 'playing') navigate(`/rooms/${encodeURIComponent(roomCode)}/game`, { replace: true });
      }, setConnectionStatus);
      return () => { controller.abort(); stop(); };
    }
    getRoomLobby(roomCode, controller.signal)
      .then(setLobby)
      .catch(() => {
        if (!controller.signal.aborted) setHasLoadError(true);
      });
    return () => controller.abort();
  }, [isDraft, roomCode, navigate]);

  const dismissNotice = useCallback(() => setNotice(null), []);
  const closeKickDialog = useCallback(() => setKickTarget(null), []);

  // 只有 mock 模式：選好劇本後，模擬其他玩家每 1 秒有一位按下準備（正式版由即時事件更新）。
  const hasScript = lobby?.script != null;
  useEffect(() => {
    if (!isMockData || !hasScript) return;
    const timer = window.setInterval(() => {
      const members = mockReadyNextPlayer();
      if (!members) {
        window.clearInterval(timer);
        return;
      }
      setLobby((current) => current && { ...current, room: { ...current.room, members } });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasScript]);

  if (hasLoadError) {
    return <p className="gm-lobby-page__message">讀取房間資料失敗，請重新整理再試一次。</p>;
  }
  if (!lobby) {
    return (
      <p className="gm-lobby-page__message" role="status">
        {!isMockData && connectionStatus === 'error' ? '無法連線，請確認已登入且是房間成員。' : '讀取房間資料中…'}
      </p>
    );
  }

  const { room, script } = lobby;
  const { gm, players, sortedMembers, readyCount, canStart } = getLobbyStats(room);
  const isStarted = room.status === 'playing';
  // 已經有劇本、而且有玩家按了準備，就不能換劇本（第一次選劇本不受限制）
  const isScriptLocked = script !== null && readyCount > 0;

  function updateRoom(patch: Partial<RoomLobbyState['room']>) {
    setLobby((current) => current && { ...current, room: { ...current.room, ...patch } });
  }

  async function changeSetting(key: keyof RoomSettings, value: boolean) {
    try {
      if (!isMockData && !isDraft) await updateRoomSettings(roomCode, { [key]: value });
      updateRoom({ settings: { ...room.settings, [key]: value } });
    } catch (error) { setNotice(error instanceof Error ? error.message : '修改設定失敗'); }
  }

  /** 選擇或更換劇本。已經有劇本、而且有玩家按了準備時不能更換。 */
  async function chooseScript(chosen: Script | ScriptApiSummary, maxPlayers: number) {
    if (isDraft) {
      if (creating.current) return;
      const time = scheduledAt ? Date.parse(scheduledAt) : Number.NaN;
      if (isPublicDraft && (!Number.isFinite(time) || time <= Date.now())) {
        setNotice('公開房間請設定未來的遊玩時間。');
        return;
      }
      creating.current = true;
      setIsCreating(true);
      try {
        const created = await createRoom({
          scriptId: chosen.id, ruleSystem: chosen.ruleSystem, settings: room.settings,
          maxPlayers, isPublic: isPublicDraft,
          ...(isPublicDraft ? { scheduledAt: new Date(time).toISOString() } : {}),
        });
        navigate(`/rooms/${encodeURIComponent(created.roomCode)}`, { replace: true });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : '建立房間失敗');
      } finally {
        creating.current = false;
        setIsCreating(false);
      }
      return;
    }
    try {
      await setRoomScript(room.roomCode, chosen);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '更換劇本失敗');
      return;
    }
    setLobby(
      (current) =>
        current && {
          ...current,
          script: chosen,
          room: { ...current.room, scriptId: chosen.id, ruleSystem: chosen.ruleSystem },
        },
    );
    setIsPickingScript(false);
    setNotice(`已選擇「${chosen.title}」`);
  }

  /** 發布、修改或清除公告（null = 清除）。 */
  async function saveAnnouncement(next: LobbyAnnouncement | null) {
    try {
      await setRoomAnnouncement(room.roomCode, next);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '儲存公告失敗');
      return;
    }
    setLobby((current) => current && { ...current, announcement: next });
    setIsEditingAnnouncement(false);
    setNotice(next ? '已發布公告' : '已清除公告');
  }

  /** 修改或清空團務須知（null = 清空）。 */
  async function saveGuide(next: LobbyGuide | null) {
    try {
      await setRoomGuide(room.roomCode, next);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '儲存團務須知失敗');
      return;
    }
    setLobby((current) => current && { ...current, guide: next });
    setNotice(next ? '已更新團務須知' : '已清空團務須知');
  }

  /** 踢除玩家（room-lobby「Remove a player」）；失敗時由確認視窗顯示錯誤。 */
  async function kick(target: { userId: string; name: string }) {
    await kickPlayer(room.roomCode, target.userId);
    setLobby((current) => current && {
      ...current,
      room: { ...current.room, members: current.room.members.filter((member) => member.userId !== target.userId) },
    });
    setKickTarget(null);
    setNotice(`已踢除「${target.name}」`);
  }

  // api 模式送出開始跑團；全員由即時狀態（status 變成 playing）進入遊戲房。
  async function startGame() {
    if (isMockData) {
      startPlaySettings(room.roomCode, room.settings);
      navigate('/preview/game-room/gm');
      return;
    }
    try { await startRoom(roomCode); }
    catch (error) { setNotice(error instanceof Error ? error.message : '開始遊戲失敗'); }
  }

  let statusMessage = '等待所有玩家準備';
  if (!isMockData && !isDraft && connectionStatus !== 'connected') statusMessage = connectionStatus === 'ended' ? '房間已結束' : '重新連線中…';
  else if (isStarted) statusMessage = '跑團已開始';
  else if (!script) statusMessage = '等待 GM 選擇劇本';
  else if (canStart) statusMessage = '等待GM開始遊戲';

  return (
    <>
      <RoomLobbyLayout
        roomCode={roomCode}
        isGm
        scriptInfo={
          <ScriptInfoPanel
            script={script}
            ruleName={lobby.ruleName}
            playStyle={lobby.playStyle}
            ruleSystem={room.ruleSystem}
            gmName={gm?.displayName ?? '—'}
            playerCount={players.length}
            maxPlayers={room.maxPlayers}
            scheduledAt={room.scheduledAt}
            onPreview={() => setIsPreviewingScript(true)}
            onChooseScript={() => setIsPickingScript(true)}
            isScriptLocked={isScriptLocked}
          />
        }
        header={<RoomLobbyHeader roomCode={room.roomCode} />}
        players={
          <PlayerList
            members={sortedMembers}
            gmId={room.gmId}
            playerCount={players.length}
            maxPlayers={room.maxPlayers}
            isTwoColumns
            onKick={!isStarted && (isMockData || connectionStatus === 'connected')
              ? (member) => setKickTarget({ userId: member.userId, name: member.characterName ?? member.displayName })
              : undefined}
          />
        }
        main={
          <GameSettingsPanel
            ruleSystem={room.ruleSystem}
            settings={room.settings}
            canChangeRule={isMockData}
            isDisconnected={!isMockData && !isDraft && connectionStatus !== 'connected'}
            onRuleSystemChange={(ruleSystem) => updateRoom({ ruleSystem })}
            onSettingChange={(key, value) => { void changeSetting(key, value); }}
          />
        }
        aside={
          <GmToolsPanel
            announcement={lobby.announcement}
            onEditAnnouncement={() => isDraft ? setNotice('請先選擇劇本以建立房間。') : setIsEditingAnnouncement(true)}
            onOpenGuide={() => isDraft ? setNotice('請先選擇劇本以建立房間。') : setIsGuideOpen(true)}
            hasScript={script !== null}
            roomCode={roomCode}
          />
        }
        isWidePlayers
        footer={
          <ReadyStatusBar
            readyCount={readyCount}
            playerCount={players.length}
            message={statusMessage}
            action={
              <StartGameButton
                hasScript={script !== null}
                canStart={canStart && (isMockData || connectionStatus === 'connected')}
                isStarted={isStarted}
                onStart={() => { void startGame(); }}
              />
            }
          />
        }
      />
      <LobbyNotice message={notice} onDismiss={dismissNotice} />
      {isPickingScript && !isScriptLocked && (
        <ScriptPickerDialog
          currentScriptId={script?.id ?? null}
          isSubmitting={isCreating}
          hasMaxPlayers={isDraft}
          extraOptions={isPublicDraft && <label>預定遊玩時間 <input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></label>}
          onSelect={(chosen, maxPlayers) => void chooseScript(chosen, maxPlayers)}
          onClose={() => setIsPickingScript(false)}
        />
      )}
      {isEditingAnnouncement && (
        <AnnouncementEditDialog
          announcement={lobby.announcement}
          onSave={(next) => void saveAnnouncement(next)}
          onClose={() => setIsEditingAnnouncement(false)}
        />
      )}
      {isGuideOpen && (
        <GuideDialog
          guide={lobby.guide}
          onSave={(next) => void saveGuide(next)}
          onClose={() => setIsGuideOpen(false)}
        />
      )}
      {kickTarget && (
        <KickPlayerDialog playerName={kickTarget.name} onKick={() => kick(kickTarget)} onCancel={closeKickDialog} />
      )}
      {isPreviewingScript && script && (
        <ScriptPreviewDialog script={script} onClose={() => setIsPreviewingScript(false)} />
      )}
    </>
  );
}
