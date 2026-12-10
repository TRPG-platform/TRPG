import type { Script } from '@takoyaki/shared';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';

import { startPlaySettings } from '../../data/roomWhispers';
import {
  getRoomLobby,
  isMockData,
  mockReadyNextPlayer,
  setRoomAnnouncement,
  setRoomGuide,
  setRoomScript,
  type LobbyAnnouncement,
  type LobbyGuide,
  type RoomLobbyState,
} from '../../data/roomLobby';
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
import ScriptPickerDialog from './gm/ScriptPickerDialog';
import { getLobbyStats } from './lobbyStats';
import './GmRoomLobbyPage.css';

// GM 房間大廳（room-lobby，設計稿 p1_TV-06.png）。
// 目前只用本地假資料，設定只改本地狀態，不送到伺服器；開始跑團直接進 GM 遊戲房預覽。
// 試做：房間剛建立時還沒有劇本，GM 在左欄選劇本；沒選劇本不能開始跑團。
// 右欄上方是佈告欄（GM 公告），按編輯鍵在彈出視窗編輯；開始跑團按鈕在底部狀態列（和 PL 的準備按鈕同位置）。
// TODO(room-lobby 3.1、3.2)：改接 API 與即時事件。

type RoomSettings = RoomLobbyState['room']['settings'];

interface GmRoomLobbyPageProps {
  roomCode: string;
}

export default function GmRoomLobbyPage({ roomCode }: GmRoomLobbyPageProps) {
  const [lobby, setLobby] = useState<RoomLobbyState | null>(null);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [isPickingScript, setIsPickingScript] = useState(false);
  const [isPreviewingScript, setIsPreviewingScript] = useState(false);
  const [isEditingAnnouncement, setIsEditingAnnouncement] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    getRoomLobby(roomCode, controller.signal)
      .then(setLobby)
      .catch(() => {
        if (!controller.signal.aborted) setHasLoadError(true);
      });
    return () => controller.abort();
  }, [roomCode]);

  const dismissNotice = useCallback(() => setNotice(null), []);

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
        讀取房間資料中…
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

  function changeSetting(key: keyof RoomSettings, value: boolean) {
    updateRoom({ settings: { ...room.settings, [key]: value } });
  }

  /** 選擇或更換劇本。已經有劇本、而且有玩家按了準備時不能更換。 */
  async function chooseScript(chosen: Script) {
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

  // TODO(room-lobby 3.2)：改成送出開始跑團，由即時事件通知全員後再進入這個房間的遊戲房。
  function startGame() {
    startPlaySettings(room.roomCode, room.settings);
    navigate('/preview/game-room/gm');
  }

  let statusMessage = '等待所有玩家準備';
  if (isStarted) statusMessage = '跑團已開始';
  else if (!script) statusMessage = '等待 GM 選擇劇本';
  else if (canStart) statusMessage = '等待GM開始遊戲';

  return (
    <>
      <RoomLobbyLayout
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
          />
        }
        main={
          <GameSettingsPanel
            ruleSystem={room.ruleSystem}
            settings={room.settings}
            onRuleSystemChange={(ruleSystem) => updateRoom({ ruleSystem })}
            onSettingChange={changeSetting}
          />
        }
        aside={
          <GmToolsPanel
            announcement={lobby.announcement}
            gmName={gm?.displayName ?? '—'}
            onEditAnnouncement={() => setIsEditingAnnouncement(true)}
            onOpenGuide={() => setIsGuideOpen(true)}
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
                canStart={canStart}
                isStarted={isStarted}
                onStart={startGame}
              />
            }
          />
        }
      />
      <LobbyNotice message={notice} onDismiss={dismissNotice} />
      {isPickingScript && !isScriptLocked && (
        <ScriptPickerDialog
          currentScriptId={script?.id ?? null}
          onSelect={(chosen) => void chooseScript(chosen)}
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
      {isPreviewingScript && script && (
        <ScriptPreviewDialog script={script} onClose={() => setIsPreviewingScript(false)} />
      )}
    </>
  );
}
