import type { Character } from '@takoyaki/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import CharacterSheetDialog from '../../components/CharacterSheetDialog';
import {
  getLobbyCharacterSheet,
  getMyLobbyCharacters,
  getRoomLobby,
  isMockData,
  lobbyFromSnapshot,
  type LobbyCharacter,
  type LobbyMember,
  type RoomLobbyState,
} from '../../data/roomLobby';
import { subscribeRoomState, updateRoomCharacter, updateRoomReady } from '../../data/roomState';
import ExampleCharacterDialog from '../characters/ExampleCharacterDialog';
import AnnouncementPanel from './components/AnnouncementPanel';
import GuideDialog from './components/GuideDialog';
import LobbyNotice from './components/LobbyNotice';
import PlayerList from './components/PlayerList';
import ReadyStatusBar from './components/ReadyStatusBar';
import RoomLobbyHeader from './components/RoomLobbyHeader';
import RoomLobbyLayout from './components/RoomLobbyLayout';
import ScriptInfoPanel from './components/ScriptInfoPanel';
import ScriptPreviewDialog from './components/ScriptPreviewDialog';
import { getLobbyStats, wasExistingCharacterCancelled } from './lobbyStats';
import CharacterLibraryList from './pl/CharacterLibraryList';
import CharacterPickerPanel, { type CharacterTab } from './pl/CharacterPickerPanel';
import CharacterSummaryCard from './pl/CharacterSummaryCard';
import CreateCharacterNotebook from './pl/CreateCharacterNotebook';
import ExistingCharacterBlockedDialog from './pl/ExistingCharacterBlockedDialog';
import ReadyButton from './pl/ReadyButton';
import { toLobbyCharacter } from './pl/toLobbyCharacter';
import './PlRoomLobbyPage.css';

// PL 房間大廳（room-lobby，設計稿 p1_TV-05.png）。
// api 模式選角色、準備都送到 /api/v1/rooms/:roomCode，並訂閱房間即時狀態；mock 模式只改本地狀態。
// GM 和 PL 共用 /rooms/:roomCode，由 routes.tsx 依目前使用者是不是 GM 決定顯示哪一頁。

interface PlRoomLobbyPageProps {
  roomCode: string;
}

export default function PlRoomLobbyPage({ roomCode }: PlRoomLobbyPageProps) {
  const navigate = useNavigate();
  const [lobby, setLobby] = useState<RoomLobbyState | null>(null);
  const [characters, setCharacters] = useState<LobbyCharacter[]>([]);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [activeTab, setActiveTab] = useState<CharacterTab>('mine');
  const [notice, setNotice] = useState<string | null>(null);
  const [isCreatingCharacter, setIsCreatingCharacter] = useState(false);
  const [isPickingExample, setIsPickingExample] = useState(false);
  const [isPreviewingScript, setIsPreviewingScript] = useState(false);
  const [isViewingSheet, setIsViewingSheet] = useState(false);
  const [sheetCharacter, setSheetCharacter] = useState<Character | null>(null);
  const [hasSheetError, setHasSheetError] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  // 在這個大廳裡新建的角色；GM 禁止既有角色時只有這些可以選。
  const [newCharacterIds, setNewCharacterIds] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState('connecting');
  // GM 打開「禁止玩家使用既有角色」、我選的角色被取消時，跳視窗提醒
  const [isExistingBlocked, setIsExistingBlocked] = useState(false);
  /** 伺服器上我目前選的角色，用來比對是不是被取消了 */
  const savedCharacterId = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    if (!isMockData) {
      savedCharacterId.current = null;
      getMyLobbyCharacters(controller.signal).then(setCharacters).catch(() => {
        if (!controller.signal.aborted) setHasLoadError(true);
      });
      const stop = subscribeRoomState(roomCode, (state) => {
        setLobby(lobbyFromSnapshot(state));
        setNewCharacterIds(state.eligibleCharacterIds);
        if (wasExistingCharacterCancelled(savedCharacterId.current, state)) setIsExistingBlocked(true);
        savedCharacterId.current =
          state.members.find((member) => member.userId === state.currentUserId)?.characterId ?? null;
        if (state.room.status === 'playing') navigate(`/rooms/${encodeURIComponent(roomCode)}/game`, { replace: true });
      }, (status) => {
        setConnectionStatus(status);
        // 被 GM 踢除：回首頁並說明原因（room-lobby「Remove a player」）
        if (status === 'kicked') navigate('/', { replace: true, state: { notice: 'GM 已將你踢出房間' } });
      });
      return () => { controller.abort(); stop(); };
    }
    Promise.all([
      getRoomLobby(roomCode, controller.signal, 'pl'),
      getMyLobbyCharacters(controller.signal),
    ])
      .then(([lobbyState, myCharacters]) => {
        setLobby(lobbyState);
        setCharacters(myCharacters);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHasLoadError(true);
      });
    return () => controller.abort();
  }, [roomCode, navigate]);

  const dismissNotice = useCallback(() => setNotice(null), []);
  const closeExistingBlocked = useCallback(() => setIsExistingBlocked(false), []);

  if (hasLoadError) {
    return <p className="pl-lobby-page__message">讀取房間資料失敗，請重新整理再試一次。</p>;
  }
  if (!lobby) {
    return (
      <p className="pl-lobby-page__message" role="status">
        {!isMockData && connectionStatus === 'error' ? '無法連線，請確認已登入且是房間成員。' : '讀取房間資料中…'}
      </p>
    );
  }

  const { room, script } = lobby;
  const { gm, players, sortedMembers, readyCount, canStart } = getLobbyStats(room);
  const me = room.members.find((member) => member.userId === lobby.currentUserId);
  const myCharacter = characters.find((character) => character.id === me?.characterId) ?? null;
  // PL 大廳的列表順序：GM → 我自己 → 其他玩家（照加入順序）。
  // 我自己的角色名字和立繪用「我的角色」裡的資料，剛選、剛建立的角色才會馬上顯示。
  const listedMembers =
    me && me.userId !== room.gmId
      ? [
          ...(gm ? [gm] : []),
          {
            ...me,
            characterName: myCharacter ? myCharacter.name || '未命名調查員' : null,
            characterPortraitUrl: myCharacter?.portraitUrl ?? null,
          },
          ...players.filter((player) => player.userId !== me.userId),
        ]
      : sortedMembers;

  function updateMe(patch: Partial<LobbyMember>) {
    setLobby(
      (current) =>
        current && {
          ...current,
          room: {
            ...current.room,
            members: current.room.members.map((member) =>
              member.userId === current.currentUserId ? { ...member, ...patch } : member,
            ),
          },
        },
    );
  }

  /** 打開「我的角色」的完整角色卡：先開視窗顯示讀取中，讀到資料後交給共用的角色卡視窗顯示。 */
  function openCharacterSheet(characterId: string) {
    setSheetCharacter(null);
    setHasSheetError(false);
    setIsViewingSheet(true);
    getLobbyCharacterSheet(characterId)
      .then(setSheetCharacter)
      .catch(() => setHasSheetError(true));
  }

  async function chooseCharacter(characterId: string) {
    if (!isMockData && connectionStatus !== 'connected') {
      setNotice('重新連線中，請稍後再選擇角色。');
      return;
    }
    // 已準備時不能換角色，要先取消準備（room-lobby「Ready state」）
    if (me?.isReady && characterId !== me.characterId) {
      setNotice('已準備，請先取消準備再更換角色。');
      return;
    }
    if (characterId !== me?.characterId) {
      try {
        if (!isMockData) {
          await updateRoomCharacter(roomCode, characterId);
          savedCharacterId.current = characterId;
        }
        updateMe({ characterId });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : '選擇角色失敗');
        return;
      }
    }
    setActiveTab('mine');
  }

  async function toggleReady() {
    if (!isMockData && connectionStatus !== 'connected') return;
    try {
      if (!isMockData) await updateRoomReady(roomCode, !me?.isReady);
      updateMe({ isReady: !me?.isReady });
    } catch (error) { setNotice(error instanceof Error ? error.message : '更新準備狀態失敗'); }
  }

  function addCreatedCharacter(character: LobbyCharacter, warning?: string) {
    setCharacters((current) => [character, ...current]);
    setNewCharacterIds((current) => [...current, character.id]);
    setIsCreatingCharacter(false);
    setIsPickingExample(false);
    void chooseCharacter(character.id);
    setNotice(warning ?? `已建立「${character.name || '未命名調查員'}」，並設為本次使用的角色`);
  }

  let statusMessage = '等待所有玩家準備';
  if (!isMockData && connectionStatus !== 'connected') statusMessage = connectionStatus === 'ended' ? '房間已結束' : '重新連線中…';
  else if (room.status === 'playing') statusMessage = '跑團已開始';
  else if (!script) statusMessage = '等待 GM 選擇劇本';
  else if (canStart) statusMessage = '等待GM開始遊戲';

  return (
    <>
      <RoomLobbyLayout
        roomCode={connectionStatus === 'ended' ? undefined : roomCode}
        scriptInfo={
          <ScriptInfoPanel
            script={script}
            ruleName={lobby.ruleName}
            playStyle={lobby.playStyle}
            ruleSystem={room.ruleSystem}
            gmName={gm?.displayName ?? '—'}
            playerCount={players.length}
            maxPlayers={room.maxPlayers}
            onPreview={() => setIsPreviewingScript(true)}
          />
        }
        header={<RoomLobbyHeader roomCode={room.roomCode} />}
        players={
          <PlayerList
            members={listedMembers}
            gmId={room.gmId}
            playerCount={players.length}
            maxPlayers={room.maxPlayers}
            currentUserId={lobby.currentUserId}
            isShowingCharacterNames
          />
        }
        main={
          <CharacterPickerPanel
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onCreateCharacter={() => { if (isMockData || connectionStatus === 'connected') setIsCreatingCharacter(true); }}
            onUseExample={() => { if (isMockData || connectionStatus === 'connected') setIsPickingExample(true); }}
            isSelectionLocked={me?.isReady ?? false}
          >
            {activeTab === 'library' ? (
              <CharacterLibraryList
                roomCode={roomCode}
                characters={characters}
                selectedId={me?.characterId ?? null}
                isExistingDisallowed={room.settings.disallowExistingCharacters}
                newCharacterIds={newCharacterIds}
                onSelect={(id) => { void chooseCharacter(id); }}
                isSelectionLocked={me?.isReady ?? false}
              />
            ) : myCharacter ? (
              <CharacterSummaryCard
                character={myCharacter}
                onViewSheet={() => openCharacterSheet(myCharacter.id)}
              />
            ) : (
              <div className="pl-lobby-page__empty">
                <p>還沒有選擇本次使用的角色。</p>
                <button
                  type="button"
                  className="pl-lobby-page__empty-button"
                  onClick={() => setActiveTab('library')}
                >
                  開始選擇角色
                </button>
              </div>
            )}
          </CharacterPickerPanel>
        }
        aside={
          <AnnouncementPanel
            announcement={lobby.announcement}
            hasGuide={lobby.guide !== null}
            onOpenGuide={() => setIsGuideOpen(true)}
          />
        }
        footer={
          <ReadyStatusBar
            readyCount={readyCount}
            playerCount={players.length}
            message={statusMessage}
            action={
              <ReadyButton
                isReady={me?.isReady ?? false}
                hasCharacter={myCharacter !== null}
                hasScript={script !== null}
                isDisconnected={!isMockData && connectionStatus !== 'connected'}
                onToggle={() => { void toggleReady(); }}
              />
            }
          />
        }
      />
      <LobbyNotice message={notice} onDismiss={dismissNotice} />
      {isGuideOpen && <GuideDialog guide={lobby.guide} onClose={() => setIsGuideOpen(false)} />}
      {isViewingSheet && (
        <CharacterSheetDialog
          character={sheetCharacter}
          hasError={hasSheetError}
          onClose={() => setIsViewingSheet(false)}
        />
      )}
      {isPreviewingScript && script && (
        <ScriptPreviewDialog script={script} onClose={() => setIsPreviewingScript(false)} />
      )}
      {isCreatingCharacter && (
        <CreateCharacterNotebook
          onCreated={addCreatedCharacter}
          onClose={() => setIsCreatingCharacter(false)}
        />
      )}
      {isPickingExample && (
        <ExampleCharacterDialog
          note="加入後會設為本次使用的角色。"
          onCreated={(character, warning) =>
            addCreatedCharacter(toLobbyCharacter(character), warning)
          }
          onClose={() => setIsPickingExample(false)}
        />
      )}
      {isExistingBlocked && <ExistingCharacterBlockedDialog onClose={closeExistingBlocked} />}
    </>
  );
}
