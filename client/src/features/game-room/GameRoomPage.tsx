import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import GameRoomLayout from './GameRoomLayout';
import type { GameRoomPreview } from '../../data';
import {
  canEditRoomStats,
  editedRoomPlayer,
  isRoomStatEvent,
  saveRoomStats,
} from '../../data/roomStatEdits';
import RoomStatEditor from './RoomStatEditor';
import { CharacterPanel, PlayerList, RoomSettings } from './GameRoomPanels';
import RoomDice from './DiceDemo';
import RoomChat, { type PrivateThread } from './RoomChat';
import { roomNpcs } from '../../data/roomNpcs';
import {
  readPlaySettings,
  setPlaySwitch,
  isSettingsChange,
  readWhisper,
  sendWhisper,
  updateWhisper,
  whisperAllowed,
  type PlaySwitch,
} from '../../data/roomWhispers';
import type { RoomMessage } from '../../data/roomChatPreview';
import { flushSync } from 'react-dom';
import { useRoomEffects } from './useRoomEffects';
import SanStatic from './SanStatic';
import SceneFullscreenToggle from './SceneFullscreenToggle';
import libraryPreview from './library-preview.jpg';

interface GameRoomPageProps {
  role: 'gm' | 'pl';
  preview: GameRoomPreview;
}

export default function GameRoomPage({ role, preview }: GameRoomPageProps) {
  const navigate = useNavigate();
  const isGm = role === 'gm';
  const [params] = useSearchParams();
  const isSceneStatic = params.get('sanEffect') !== 'full';
  const actor = {
    role,
    characterId: preview.character.id,
    readOnly: params.get('mode') === 'preview',
  };
  const roomId = preview.room.id;
  const readPlayers = useCallback(
    () => preview.players.map((player) => editedRoomPlayer(roomId, player)),
    [preview.players, roomId],
  );
  const [players, setPlayers] = useState(readPlayers);
  const ownPlayer = players.find((player) => player.id === actor.characterId);
  const [editPlayer, setEditPlayer] = useState<GameRoomPreview['players'][number] | null>(null);
  useEffect(() => {
    setPlayers(readPlayers());
    function receive(event: StorageEvent) {
      if (isRoomStatEvent(roomId, event)) setPlayers(readPlayers());
    }
    window.addEventListener('storage', receive);
    return () => window.removeEventListener('storage', receive);
  }, [roomId, readPlayers]);
  const [activeChat, setActiveChat] = useState('main');
  const [privateThreads, setPrivateThreads] = useState<PrivateThread[]>([]);
  const [speakerId, setSpeakerId] = useState('gm');
  const composer = useRef<HTMLTextAreaElement>(null);
  function chooseSpeaker(id: string) {
    flushSync(() => {
      setSpeakerId(id);
      setActiveChat('main');
    });
    composer.current?.focus();
  }
  const gmName = '投沒透';
  const code = preview.room.roomCode;
  const defaults = preview.room.settings;
  const me = isGm ? 'gm' : preview.character.id;
  const [settings, setSettings] = useState(() => readPlaySettings(code, defaults));
  function changeSetting(key: PlaySwitch, value: boolean) {
    setPlaySwitch(code, key, value);
    setSettings(readPlaySettings(code, defaults));
  }
  const isSceneFullscreen = settings.isSceneFullscreen ?? false;
  const { damage, sanShock, ownDamage } = useRoomEffects(
    players,
    me,
    isGm,
    settings.enableEffects && !actor.readOnly,
  );
  const [whispers, setWhispers] = useState<RoomMessage[]>([]);
  const rememberPeer = useCallback(
    (peer: string) => {
      const name = peer === 'gm' ? gmName : preview.players.find((p) => p.id === peer)?.name;
      if (!name) return;
      const id = 'dm:' + peer;
      setPrivateThreads((current) =>
        current.some((t) => t.id === id) ? current : [...current, { id, recipients: [name] }],
      );
    },
    [preview.players],
  );
  useEffect(() => {
    const initial: RoomMessage[] = [];
    for (const key of Object.keys(localStorage)) {
      const entry = readWhisper(code, key, me);
      if (entry) {
        initial.push(entry.message);
        rememberPeer(entry.peer);
      }
    }
    setWhispers(initial.sort((a, b) => b.time - a.time));
    function receive(event: StorageEvent) {
      if (isSettingsChange(code, event.key)) setSettings(readPlaySettings(code, defaults));
      if (!event.key) return;
      if (!event.newValue) {
        try {
          const removed = event.oldValue ? (JSON.parse(event.oldValue) as RoomMessage) : null;
          if (removed?.id)
            setWhispers((current) => current.filter((message) => message.id !== removed.id));
        } catch {
          /* Ignore unrelated storage values. */
        }
        return;
      }
      const entry = readWhisper(code, event.key, me);
      if (entry) {
        setWhispers((current) => [
          entry.message,
          ...current.filter((message) => message.id !== entry.message.id),
        ]);
        rememberPeer(entry.peer);
      }
    }
    window.addEventListener('storage', receive);
    return () => window.removeEventListener('storage', receive);
  }, [code, me, defaults, rememberPeer]);
  const [assetCategory, setAssetCategory] = useState<'背景' | 'NPC'>('背景');

  const [abilityId, setAbilityId] = useState<string | null>(null);
  const abilityPlayer = players.find((player) => player.id === abilityId);
  const abilityCloseTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(abilityCloseTimer.current), []);

  function closeAbilityPreview() {
    window.clearTimeout(abilityCloseTimer.current);
    setAbilityId(null);
  }

  function scheduleAbilityClose() {
    window.clearTimeout(abilityCloseTimer.current);
    abilityCloseTimer.current = window.setTimeout(closeAbilityPreview, 250);
  }

  function showAbilityPreview(player: GameRoomPreview['players'][number]) {
    window.clearTimeout(abilityCloseTimer.current);
    setAbilityId(player.id);
  }
  function openPrivateThread(peer: string) {
    if (!whisperAllowed(settings, me, peer) || actor.readOnly) return;
    rememberPeer(peer);
    setActiveChat('dm:' + peer);
    closeAbilityPreview();
  }

  return (
    <GameRoomLayout
      roomCode={preview.room.roomCode}
      isGm={isGm}
      onBack={() => navigate('/')}
      overlay={sanShock && !isSceneStatic && <SanStatic key={sanShock} />}
      sidebar={
        <>
          {isGm ? (
            <>
              <PlayerList
                damage={settings.enableEffects ? damage?.amounts : undefined}
                onPreview={showAbilityPreview}
                onPreviewLeave={scheduleAbilityClose}
                activePlayer={abilityPlayer?.name}
                players={players}
                onWhisper={settings.allowGmToPlayerWhispers ? openPrivateThread : undefined}
              />
              <RoomSettings
                room={{ ...preview.room, settings }}
                onSwitch={changeSetting}
              />
            </>
          ) : (
            <CharacterPanel
              damage={ownDamage}
              character={preview.character}
              stats={ownPlayer ?? preview.stats}
              onEdit={
                ownPlayer && canEditRoomStats(actor, ownPlayer.id)
                  ? () => setEditPlayer(ownPlayer)
                  : undefined
              }
            />
          )}
        </>
      }
      scene={
        <>
          <section
            className={`game-room__panel game-room__scene${ownDamage ? ' game-room__scene--hit' : ''}`}
            aria-labelledby="scene-title"
          >
            <div className="game-room__scene-bar">
              <h2 id="scene-title">場景：{preview.scene}</h2>
              {isGm && (
                <SceneFullscreenToggle
                  isChecked={isSceneFullscreen}
                  onChange={(value) => changeSetting('isSceneFullscreen', value)}
                />
              )}
            </div>
            <div className="game-room__scene-image" data-fullscreen={isSceneFullscreen}>
              <img src={libraryPreview} alt={preview.scene} />
              {sanShock && isSceneStatic && <SanStatic key={sanShock} />}
            </div>
            {ownDamage && (
              <span key={damage?.id} className="game-room__hit-overlay" aria-hidden="true" />
            )}
          </section>
          {abilityPlayer && (
            <aside
              className="game-room__player-flyout"
              aria-label={`${abilityPlayer.name} 的能力值`}
              onPointerEnter={() => window.clearTimeout(abilityCloseTimer.current)}
              onPointerLeave={scheduleAbilityClose}
            >
              <div className="game-room__player-flyout-bar">
                <strong>能力值</strong>
                <button
                  type="button"
                  aria-label={`關閉 ${abilityPlayer.name} 的能力值`}
                  onClick={closeAbilityPreview}
                >
                  ×
                </button>
              </div>
              <CharacterPanel
                character={abilityPlayer}
                stats={abilityPlayer}
                onEdit={
                  canEditRoomStats(actor, abilityPlayer.id)
                    ? () => setEditPlayer(abilityPlayer)
                    : undefined
                }
              />
            </aside>
          )}
        </>
      }
      chat={
        <>
          <RoomChat
            senderId={me}
            onUpdateWhisper={(message) => {
              updateWhisper(code, me, message);
              setWhispers((current) =>
                message.deleted
                  ? current.filter((item) => item.id !== message.id)
                  : current.map((item) => (item.id === message.id ? message : item)),
              );
            }}
            whispers={whispers}
            whisperEnabled={!actor.readOnly && whisperAllowed(settings, me, activeChat.slice(3))}
            onWhisper={(message) => {
              const peer = activeChat.slice(3);
              if (actor.readOnly || !activeChat.startsWith('dm:'))
                throw new Error('無法傳送密語。');
              sendWhisper(code, defaults, me, peer, message);
              setWhispers((current) => [message, ...current]);
            }}
            roomId={roomId}
            composer={composer}
            speakerId={speakerId}
            onChooseSpeaker={chooseSpeaker}
            role={isGm ? 'GM' : 'PL'}
            name={isGm ? gmName : preview.character.name}
            threads={privateThreads}
            activeTab={activeChat}
            onTabChange={setActiveChat}
            onCloseThread={(id) => {
              setPrivateThreads((current) => current.filter((thread) => thread.id !== id));
              setActiveChat((current) => (current === id ? 'ooc' : current));
            }}
          />
        </>
      }
      players={
        <>
          <PlayerList
            gmName={gmName}
            onWhisperGm={
              settings.allowGmToPlayerWhispers && !actor.readOnly
                ? () => openPrivateThread('gm')
                : undefined
            }
            players={players}
            ownPlayerName={preview.character.name}
            onWhisper={
              settings.allowPlayerToPlayerWhispers && !actor.readOnly
                ? openPrivateThread
                : undefined
            }
          />
        </>
      }
      tools={
        <>
          <section className="game-room__panel game-room__dice" aria-labelledby="dice-title">
            <h2 id="dice-title">擲骰</h2>
            <div className="game-room__panel-body">
              <RoomDice preview={preview} />
            </div>
          </section>
          {isGm ? (
            <section className="game-room__panel game-room__assets" aria-label="素材庫">
              <div className="game-room__asset-controls" role="group" aria-label="素材類別">
                {(['背景', 'NPC'] as const).map((category) => (
                  <button
                    key={category}
                    type="button"
                    aria-pressed={assetCategory === category}
                    onClick={() => setAssetCategory(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
              <div className="game-room__asset-grid">
                {assetCategory === '背景' && <img src={libraryPreview} alt={preview.scene} />}
                {assetCategory === 'NPC' &&
                  roomNpcs.map((npc) => (
                    <button
                      type="button"
                      key={npc.id}
                      className="game-room__npc"
                      aria-label={`以${npc.name}發言`}
                      aria-pressed={speakerId === npc.id && activeChat === 'main'}
                      onClick={() => chooseSpeaker(npc.id)}
                    >
                      <img src={npc.portrait} alt="" />
                      <span>{npc.name}</span>
                    </button>
                  ))}
                {assetCategory === '背景' &&
                  Array.from({ length: 5 }, (_, index) => <span key={index} aria-hidden="true" />)}
              </div>
            </section>
          ) : (
            <section className="game-room__panel game-room__map" aria-labelledby="map-title">
              <h2 id="map-title">場景地圖</h2>
              <div className="game-room__map-content">目前沒有場景地圖</div>
            </section>
          )}
        </>
      }
      dialogs={
        <>
          {editPlayer && canEditRoomStats(actor, editPlayer.id) && (
            <RoomStatEditor
              key={editPlayer.id}
              player={editPlayer}
              canEditAttributes={actor.role === 'gm'}
              onClose={() => setEditPlayer(null)}
              onSave={async (changes) => {
                await saveRoomStats(roomId, actor, editPlayer, changes);
                setPlayers(readPlayers());
              }}
            />
          )}
        </>
      }
    />
  );
}
