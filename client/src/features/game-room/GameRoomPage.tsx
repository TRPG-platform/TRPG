import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import RoomTopNav from '../../components/RoomTopNav';
import type { GameRoomPreview } from '../../data';
import {
  canEditRoomStats,
  editedRoomPlayer,
  isRoomStatEvent,
  saveRoomStats,
} from '../../data/roomStatEdits';
import RoomStatEditor from './RoomStatEditor';
import { CharacterPanel, ClueMemo, PlayerList, RoomSettings } from './GameRoomPanels';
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
} from '../../data/roomWhispers';
import type { RoomMessage } from '../../data/roomChatPreview';
import { flushSync } from 'react-dom';
import SanStatic from './SanStatic';
import libraryPreview from './library-preview.jpg';
import './GameRoomPage.css';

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
  const previousPlayers = useRef(players);
  const damageSequence = useRef(0);
  const [damage, setDamage] = useState<{ id: number; amounts: Record<string, number> } | null>(
    null,
  );
  const previousSan = useRef(ownPlayer?.san);
  const sanSequence = useRef(0);
  const [sanShock, setSanShock] = useState<number | null>(null);

  useEffect(() => {
    const before = previousPlayers.current;
    previousPlayers.current = players;
    if (!settings.enableEffects || actor.readOnly) {
      setDamage(null);
      return;
    }
    const amounts: Record<string, number> = {};
    for (const player of players) {
      if (!isGm && player.id !== me) continue;
      const previous = before.find(({ id }) => id === player.id);
      if (!previous) continue;
      const loss = Number(previous.hp.split('/')[0]) - Number(player.hp.split('/')[0]);
      if (loss > 0) amounts[player.id] = loss;
    }
    if (Object.keys(amounts).length) {
      damageSequence.current += 1;
      setDamage({ id: damageSequence.current, amounts });
    }
  }, [players, settings.enableEffects, actor.readOnly, isGm, me]);

  useEffect(() => {
    const previous = previousSan.current;
    previousSan.current = ownPlayer?.san;
    if (isGm || actor.readOnly || !settings.enableEffects || !previous || !ownPlayer) {
      setSanShock(null);
      return;
    }
    const before = Number(previous.split('/')[0]);
    const current = Number(ownPlayer.san.split('/')[0]);
    if (current < before) {
      sanSequence.current += 1;
      setSanShock(sanSequence.current);
    }
  }, [ownPlayer, isGm, actor.readOnly, settings.enableEffects]);

  useEffect(() => {
    if (!sanShock) return;
    const timer = window.setTimeout(() => setSanShock(null), 320);
    return () => window.clearTimeout(timer);
  }, [sanShock]);

  useEffect(() => {
    if (!damage) return;
    const timer = window.setTimeout(() => setDamage(null), 850);
    return () => window.clearTimeout(timer);
  }, [damage]);
  const ownDamage = !isGm && settings.enableEffects ? damage?.amounts[me] : undefined;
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
  const memoKey = `takoyaki.game-room.memo:${roomId}:${me}`;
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
    <main className="game-room">
      <RoomTopNav
        roomCode={preview.room.roomCode}
        backLabel="返回首頁"
        onBack={() => navigate('/')}
      />

      <div className="game-room__layout">
        <aside className="game-room__sidebar" aria-label={isGm ? 'GM 控制區' : '我的角色'}>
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
                onSwitch={(key, value) => {
                  setPlaySwitch(code, key, value);
                  setSettings(readPlaySettings(code, defaults));
                }}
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
        </aside>

        <div className="game-room__center">
          <div className="game-room__scene-anchor">
            <section
              className={`game-room__panel game-room__scene${ownDamage ? ' game-room__scene--hit' : ''}`}
              aria-labelledby="scene-title"
            >
              <h2 id="scene-title">場景：{preview.scene}</h2>
              <div className="game-room__scene-image">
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
          </div>
          <div className={isGm ? undefined : 'game-room__pl-conversation'}>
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
            {!isGm && (
              <div className="game-room__pl-players">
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
              </div>
            )}
          </div>
        </div>
        {sanShock && !isSceneStatic && <SanStatic key={sanShock} />}

        <aside className="game-room__sidebar" aria-label="擲骰、房間資訊與備忘錄">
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
          <ClueMemo key={memoKey} storageKey={memoKey} />
        </aside>
      </div>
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
    </main>
  );
}
