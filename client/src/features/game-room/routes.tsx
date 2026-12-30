import { Navigate, useNavigate, useParams, useSearchParams, type RouteObject } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { dataSource, getGameRoomPreview } from '../../data';
import { leaveRoom, subscribeRoomState, updateRoomSettings, type RoomStateSnapshot } from '../../data/roomState';
import {
  changeRoomScene, changeSceneAccess, goToScene, listRoomAssets, loadRoomScene, removeRoomAsset, roomAssetUrl,
  type RoomAsset, type RoomScene,
} from '../../data/roomScenes';
import type { PlaySwitch } from '../../data/roomWhispers';
import SanStatic from './SanStatic';
import LeaveGameDialog from './LeaveGameDialog';
import { useRoomEffects } from './useRoomEffects';
import GameRoomLayout from './GameRoomLayout';
import { listRoomScriptNpcs } from '../../data/scripts';
import GameRoomPage from './GameRoomPage';
import SceneSwitchGrid from './SceneSwitchGrid';
import SceneMap from './SceneMap';
import SceneFullscreenToggle from './SceneFullscreenToggle';
import SpeakerPortraits from './SpeakerPortraits';
import { npcObjectPosition } from '../../data/npcImagePosition';
import { addSpeaker, speakerOf, syncSpeakers, type Speaker } from './speakers';
import { clearNpcImages } from './npcImages';
import { useSceneColors } from './sceneColors';
import LiveRoomChat from './LiveRoomChat';
import GmScriptTab from './GmScriptTab';
import LiveRoomDice from './LiveRoomDice';
import { MAX_VISIBLE_MAP_SCENES } from './sceneScroll';
import LiveCharacterPanel from './LiveCharacterPanel';
import LiveCharacterSummary from './LiveCharacterSummary';
import { PlayerList, RoomSettings } from './GameRoomPanels';
import SettingSwitch from '../room-lobby/gm/SettingSwitch';
import { resolveEffects, usePersonalEffects } from './effectsPreference';
import LoadingPage from '../loading/LoadingPage';
import HiddenRoomNotice from '../admin/HiddenRoomNotice';
import { hiddenRoomMessage } from '../admin/hiddenRoom';

function PreviewGameRoom({ role, playerId }: { role: 'gm' | 'pl'; playerId?: string }) {
  const [params] = useSearchParams();
  const preview = getGameRoomPreview();
  if (!preview) return <p>請以 mock 模式啟動遊戲房預覽。</p>;
  const player =
    role === 'pl' && preview.players.find((p) => p.id === (playerId ?? params.get('player')));
  if (player)
    preview.character = {
      ...preview.character,
      id: player.id,
      name: player.name,
      occupation: player.occupation,
    };
  return <GameRoomPage key={role + preview.character.id} role={role} preview={preview} />;
}

function GameRoomRoute() {
  const { roomCode = '' } = useParams();
  return <LiveGameRoom key={roomCode} roomCode={roomCode} />;
}

function LiveGameRoom({ roomCode }: { roomCode: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<RoomStateSnapshot | null>(null);
  const [status, setStatus] = useState('connecting');
  const [settingsError, setSettingsError] = useState('');
  const [requestedPeer, setRequestedPeer] = useState<{ id: string; sequence: number } | null>(null);
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const [pinnedMember, setPinnedMember] = useState<string | null>(null);
  // 能力值視窗釘住後，點視窗以外的地方就關閉；點玩家名字由 onSelectPlayer 處理（同一位關閉、別人切換）
  useEffect(() => {
    if (!pinnedMember) return;
    const closeOutside = ({ target }: PointerEvent) => {
      if (!(target instanceof Element) || target.closest('.game-room__player-flyout, .game-room__player-preview')) return;
      setSelectedMember(null);
      setPinnedMember(null);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [pinnedMember]);
  const [summaryMember, setSummaryMember] = useState<string | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  useEffect(() => clearNpcImages, []);
  useEffect(() => subscribeRoomState(roomCode, setState, setStatus), [roomCode]);
  const [npcList, setNpcList] = useState<{ scriptId: string; items: Awaited<ReturnType<typeof listRoomScriptNpcs>>; error?: string }>();
  const [selectedNpc, setSelectedNpc] = useState('');
  const [assetCategory, setAssetCategory] = useState<'背景' | 'NPC'>('背景');
  const [scene, setScene] = useState<RoomScene | null>(null);
  const [assets, setAssets] = useState<RoomAsset[]>([]);
  const [assetError, setAssetError] = useState('');
  const [isChangingAssets, setIsChangingAssets] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [speakers, setSpeakers] = useState<readonly Speaker[]>([]);
  /** 開始讀取場景之後才收到的發言；伺服器回傳的名單可能還沒有這些人 */
  const newerSpeakers = useRef<Speaker[]>([]);
  /** 畫面上的立繪屬於哪個場景；undefined = 還沒讀到場景 */
  const speakersSceneId = useRef<string | null | undefined>(undefined);
  /** 聊天每次連上就加一，重新讀取場景，補上斷線期間的發言者 */
  const [connectionCount, setConnectionCount] = useState(0);
  const roomVersion = state?.version;
  const gmId = state?.room.gmId;
  const canManageAssets = Boolean(state && (state.currentUserId === state.room.gmId || !state.room.settings.disallowPlayerUploads));
  useEffect(() => {
    if (roomVersion === undefined || gmId === undefined) return;
    const controller = new AbortController();
    const updateError = (error: unknown) => {
      if (!controller.signal.aborted) setAssetError(error instanceof Error ? error.message : '無法讀取場景素材。');
    };
    newerSpeakers.current = [];
    loadRoomScene(roomCode, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setScene(result);
      // 換了場景就改成新場景的發言者；同一個場景只補上漏掉的人，原本的人位置不變
      const hasMoved = speakersSceneId.current !== result.backgroundAssetId;
      speakersSceneId.current = result.backgroundAssetId;
      const newer = newerSpeakers.current;
      setSpeakers((current) => syncSpeakers(result.speakers, hasMoved ? [] : current, newer, gmId, result.awayPlayerIds));
    }).catch(updateError);
    if (canManageAssets) {
      listRoomAssets(roomCode, controller.signal).then((result) => {
        if (!controller.signal.aborted) setAssets(result);
      }).catch(updateError);
    }
    return () => controller.abort();
  }, [roomCode, roomVersion, canManageAssets, gmId, connectionCount]);

  /** 勾選後先更新畫面，不等伺服器通知；失敗時還原 */
  function changeAccess(sceneId: string, playerIds: string[], isOpen: boolean) {
    const before = scene;
    setScene((current) => current && {
      ...current,
      memberScenes: current.memberScenes?.map((member) => {
        if (!playerIds.includes(member.userId)) return member;
        const others = member.openSceneIds.filter((id) => id !== sceneId);
        return { ...member, openSceneIds: isOpen ? [...others, sceneId] : others };
      }),
    });
    void updateAssets(async () => {
      try {
        await changeSceneAccess(roomCode, sceneId, playerIds, isOpen);
      } catch (error) {
        setScene(before);
        throw error;
      }
    });
  }

  async function updateAssets(action: () => Promise<void>) {
    setIsChangingAssets(true);
    setAssetError('');
    try { await action(); }
    catch (error) { setAssetError(error instanceof Error ? error.message : '素材操作失敗。'); }
    finally { setIsChangingAssets(false); }
  }
  const [speakerRequest, setSpeakerRequest] = useState(0);
  /** GM 聊天區的「劇本」分頁打開了沒（點 NPC 發言、開私訊時自動關掉） */
  const [isScriptOpen, setScriptOpen] = useState(false);
  function chooseSidebarSpeaker(id: string) {
    setScriptOpen(false);
    setSelectedNpc(id);
    setSpeakerRequest((previous) => previous + 1);
  }
  const gmScriptId = state && state.currentUserId === state.room.gmId ? state.room.scriptId : null;
  useEffect(() => {
    setSelectedNpc('');
    if (!gmScriptId) return;
    const controller = new AbortController();
    listRoomScriptNpcs(roomCode, controller.signal).then((items) => {
      if (!controller.signal.aborted) setNpcList({ scriptId: gmScriptId, items });
    }).catch(() => {
      if (!controller.signal.aborted) setNpcList({ scriptId: gmScriptId, items: [], error: '無法讀取劇本的 NPC。' });
    });
    return () => controller.abort();
  }, [gmScriptId, roomCode]);
  const currentNpcList = npcList?.scriptId === gmScriptId ? npcList : undefined;
  const npcs = currentNpcList?.items ?? [];
  const speaker = npcs.some((npc) => npc.id === selectedNpc) ? selectedNpc : '';
  const players = useMemo(() => (state?.members ?? []).filter((member) => member.userId !== state?.room.gmId).map((member) => ({
    id: member.userId, name: member.characterName ?? member.displayName, occupation: member.occupation ?? '',
    portraitUrl: member.characterPortraitUrl ?? member.avatarUrl,
    hp: member.hp ? `${member.hp.current}/${member.hp.max}` : undefined,
    san: member.san ? `${member.san.current}/${member.san.max}` : undefined,
    hasCharacter: Boolean(member.characterId),
  })), [state]);
  const isGm = Boolean(state && state.currentUserId === state.room.gmId);
  // 背景場景依順序取色；玩家列表和背景縮圖用同一組顏色
  const backgroundScenes = useMemo(() => assets.filter((asset) => asset.category === 'background')
    .map((asset) => ({ id: asset.id, name: asset.name, imageUrl: roomAssetUrl(roomCode, asset.id) })), [assets, roomCode]);
  const sceneColors = useSceneColors(isGm ? backgroundScenes : []);
  // GM 的房間特效管全部人；玩家另有自己的開關，只影響自己的畫面
  const [isPersonalEffects, setPersonalEffects] = usePersonalEffects();
  const isRoomEffects = state?.room.settings.enableEffects ?? false;
  const isEffectsOn = resolveEffects(isRoomEffects, isPersonalEffects, isGm);
  const viewState = useMemo(() => (state && state.room.settings.enableEffects !== isEffectsOn
    ? { ...state, room: { ...state.room, settings: { ...state.room.settings, enableEffects: isEffectsOn } } }
    : state), [state, isEffectsOn]);
  const { damage, ownDamage, sanShock } = useRoomEffects(players, state?.currentUserId ?? '', isGm, isEffectsOn);
  const [params] = useSearchParams();
  const isSceneStatic = params.get('sanEffect') !== 'full';
  // 管理員下架的房間（#256）：用網址打開時顯示下架訊息，不進遊戲畫面
  const hiddenMessage = state ? hiddenRoomMessage(state) : null;
  if (hiddenMessage) return <HiddenRoomNotice message={hiddenMessage} />;
  // ended 通知可能早於初次快照；已結束的房間不再停留於載入或遊戲畫面。
  if (status === 'ended' || state?.room.status === 'ended') {
    return <Navigate to="/game-end" replace state={{ roomCode, isGm }} />;
  }
  if (!state || !viewState) {
    return status === 'error'
      ? <HiddenRoomNotice message="無法讀取房間，請確認登入與房間權限。" />
      : <LoadingPage />;
  }
  const manageableAssets = assets.filter((asset) => assetCategory === '背景'
    ? asset.category === 'background' && asset.uploaderId
    : asset.category !== 'background');
  const gm = state.members.find((member) => member.userId === state.room.gmId);
  function openWhisper(peerId: string) {
    setScriptOpen(false);
    setRequestedPeer((previous) => ({ id: peerId, sequence: (previous?.sequence ?? 0) + 1 }));
  }
  function previewPlayer(id: string) {
    window.clearTimeout(closeTimer.current);
    setSelectedMember(id);
  }
  function changeSetting(key: PlaySwitch, value: boolean) {
    setSettingsError('');
    void updateRoomSettings(roomCode, { [key]: value }).catch((error: unknown) => setSettingsError(error instanceof Error ? error.message : '更新設定失敗'));
  }
  const isSceneFullscreen = state.room.settings.isSceneFullscreen ?? false;
  const roster = <PlayerList
    damage={damage?.amounts}
    gmAvatar={gm?.avatarUrl}
    ownPlayerId={state.currentUserId}
    gmName={isGm ? undefined : gm?.displayName}
    onWhisperGm={!isGm && gm && state.room.settings.allowGmToPlayerWhispers ? () => openWhisper(gm.userId) : undefined}
    players={players}
    ownPlayerName={players.find((player) => player.id === state.currentUserId)?.name}
    onWhisper={(isGm ? state.room.settings.allowGmToPlayerWhispers : state.room.settings.allowPlayerToPlayerWhispers)
      ? openWhisper : undefined}
    canSelectPlayer={(player) => player.hasCharacter && player.id !== state.currentUserId}
    previewLabel={isGm ? '能力值' : '角色簡介'}
    onSelectPlayer={(player) => {
      if (!isGm) { setSummaryMember(player.id); return; }
      if (pinnedMember === player.id) { setSelectedMember(null); setPinnedMember(null); return; }
      previewPlayer(player.id);
      setPinnedMember(player.id);
    }}
    onPreview={isGm ? (player) => { if (!pinnedMember) previewPlayer(player.id); } : undefined}
    onPreviewLeave={isGm && !pinnedMember ? () => {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(() => setSelectedMember(null), 250);
    } : undefined}
    activePlayer={players.find((player) => player.id === selectedMember)?.name}
    sceneOf={isGm ? (player) => {
      const place = scene?.memberScenes?.find((item) => item.userId === player.id);
      if (!place?.backgroundAssetId) return undefined;
      return { name: place.caption, color: sceneColors[place.backgroundAssetId]?.color ?? 'transparent' };
    } : undefined}
  />;
  return (
    <GameRoomLayout
      roomCode={roomCode}
      isGm={isGm}
      onBack={() => { if (status === 'ended') navigate('/'); else setIsLeaving(true); }}
      overlay={sanShock && !isSceneStatic && <SanStatic key={sanShock} />}
      ended={status === 'ended'}
      sidebar={<>
        {!isGm && <LiveCharacterPanel damage={ownDamage} code={roomCode} userId={state.currentUserId} characterId={state.members.find((member) => member.userId === state.currentUserId)?.characterId ?? null} isGm={false} version={state.version} />}
        {isGm && roster}
        {state.currentUserId === state.room.gmId && <RoomSettings room={state.room} canChange={status === 'connected'} onSwitch={changeSetting} />}
        {settingsError && <p role="alert">{settingsError}</p>}
      </>}
      scene={<>
        <section className={`game-room__panel game-room__scene${ownDamage ? ' game-room__scene--hit' : ''}`} aria-labelledby="scene-title">
            <div className="game-room__scene-bar">
              <h2 id="scene-title">{scene?.caption ? `場景：${scene.caption}` : '場景'}</h2>
              {!isGm && <SettingSwitch
                label={isRoomEffects ? '特效' : '特效（GM 已關閉）'}
                isChecked={isRoomEffects && isPersonalEffects}
                onChange={isRoomEffects ? setPersonalEffects : undefined}
              />}
              {isGm && <SceneFullscreenToggle
                isChecked={isSceneFullscreen}
                isDisabled={status !== 'connected'}
                onChange={(value) => changeSetting('isSceneFullscreen', value)}
              />}
            </div>
            <div className="game-room__scene-image" data-fullscreen={isSceneFullscreen}>
              {scene?.backgroundAssetId
                ? <img src={roomAssetUrl(roomCode, scene.backgroundAssetId)} alt={scene.caption} />
                : <p className="game-room__panel-body">尚未設定場景</p>}
              {scene?.backgroundAssetId && <SpeakerPortraits roomCode={roomCode} speakers={speakers} members={state.members} departedMembers={state.departedMembers} />}
              {sanShock && isSceneStatic && <SanStatic key={sanShock} />}
              {scene && (scene.shownPortraitIds.length > 0 || scene.shownPropId) && <div className="game-room__asset-grid" aria-label="場景展示素材">
                {[...scene.shownPortraitIds, ...(scene.shownPropId ? [scene.shownPropId] : [])].map((id) => (
                  <img key={id} src={roomAssetUrl(roomCode, id)} alt="場景展示素材" />
                ))}
              </div>}
            </div>
            {ownDamage && <span key={damage?.id} className="game-room__hit-overlay" aria-hidden="true" />}
          </section>
          {isGm && selectedMember && players.some((player) => player.id === selectedMember) && <aside className="game-room__player-flyout" aria-label="玩家能力值" onPointerEnter={() => window.clearTimeout(closeTimer.current)} onPointerLeave={() => {
            if (!pinnedMember) closeTimer.current = window.setTimeout(() => setSelectedMember(null), 250);
          }}>
            <div className="game-room__player-flyout-bar"><strong>能力值</strong><button type="button" aria-label="關閉能力值" onClick={() => { setSelectedMember(null); setPinnedMember(null); }}>×</button></div>
            <LiveCharacterPanel key={selectedMember} code={roomCode} userId={selectedMember} characterId={state.members.find((member) => member.userId === selectedMember)?.characterId ?? null} isGm version={state.version} onBeginEdit={() => setPinnedMember(selectedMember)} />
          </aside>}
      </>}
      chat={<>
        <LiveRoomChat code={roomCode} state={state} npcs={npcs} speaker={speaker} setSpeaker={setSelectedNpc} speakerRequest={speakerRequest} requestedPeer={requestedPeer}
          onConnect={() => setConnectionCount((count) => count + 1)}
          scriptTab={isGm ? { isOpen: isScriptOpen, onOpenChange: setScriptOpen, content: <GmScriptTab code={roomCode} scriptId={gmScriptId}
            isOpen={isScriptOpen} scenes={backgroundScenes}
            currentSceneName={backgroundScenes.find((item) => item.id === scene?.backgroundAssetId)?.name ?? scene?.caption ?? null}
            isSwitchDisabled={isChangingAssets || status !== 'connected'}
            onSwitchScene={(sceneId) => void updateAssets(() => changeRoomScene(roomCode, 'background', sceneId))} /> } : undefined}
          onSceneSpeech={(message) => {
            const next = speakerOf(message, state.room.gmId);
            if (!next) return;
            newerSpeakers.current = [...newerSpeakers.current, next];
            setSpeakers((current) => addSpeaker(current, next));
          }} />
      </>}
      players={<>
        {roster}
      </>}
      tools={<>
        <LiveRoomDice code={roomCode} state={viewState} />
        {!isGm && <SceneMap
          roomCode={roomCode}
          scenes={scene?.openScenes ?? []}
          currentSceneId={scene?.backgroundAssetId ?? null}
          isDisabled={status !== 'connected'}
          onGo={(sceneId) => goToScene(roomCode, sceneId)}
        />}
        {isGm && <section className="game-room__panel game-room__assets" aria-label="素材庫">
          <div className="game-room__asset-controls" role="group" aria-label="素材類別">
            {(['背景', 'NPC'] as const).map((category) => (
              <button key={category} type="button" aria-pressed={assetCategory === category}
                onClick={() => setAssetCategory(category)}>{category}</button>
            ))}
          </div>
          {assetError && <p role="alert">{assetError}</p>}
          {assetCategory === 'NPC' && isGm && <div className="game-room__asset-pane">
          {!gmScriptId && <p className="game-room__panel-body">尚未選擇劇本。</p>}
          {currentNpcList?.error && <p role="alert">{currentNpcList.error}</p>}
          {gmScriptId && !currentNpcList && <p role="status">讀取 NPC 中…</p>}
          {/* 和背景清單一樣：第 5 個 NPC 開始在框內捲動，不把整欄撐長 */}
          <div className="game-room__asset-grid game-room__npc-grid" data-scroll={npcs.length > MAX_VISIBLE_MAP_SCENES}>
            {npcs.map((npc) => <button key={npc.id} type="button" className="game-room__npc"
              aria-pressed={speaker === npc.id} onClick={() => chooseSidebarSpeaker(npc.id)}>
              {/* 沒有照片時放一塊一樣 16:9 的替代圖，每格才會一樣高、名字固定在下面 */}
              {npc.imageUrl ? <img src={npc.imageUrl} alt="" style={{ objectPosition: npcObjectPosition(npc.imagePosition) }} /> : <span className="game-room__npc-empty" aria-hidden="true">
                <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4.2" /><path d="M3.5 21c.8-4.6 4.2-7 8.5-7s7.7 2.4 8.5 7z" /></svg>
              </span>}
              <span>{npc.name}</span>
            </button>)}
          </div>
          </div>}
          {assetCategory === '背景' && isGm && <SceneSwitchGrid
            scenes={backgroundScenes}
            colors={sceneColors}
            players={players}
            playerScenes={Object.fromEntries((scene?.memberScenes ?? []).map((item) => [item.userId, item.backgroundAssetId]))}
            openScenes={Object.fromEntries((scene?.memberScenes ?? []).map((item) => [item.userId, item.openSceneIds]))}
            currentSceneId={scene?.backgroundAssetId ?? null}
            isDisabled={isChangingAssets || status !== 'connected'}
            onView={(sceneId) => void updateAssets(() => changeRoomScene(roomCode, 'background', sceneId))}
            onChangeAccess={changeAccess}
          />}
          {manageableAssets.length > 0 && <ul className="game-room__asset-grid">
            {manageableAssets.map((asset) => {
              const shown = scene?.shownPortraitIds.includes(asset.id) || scene?.shownPropId === asset.id;
              const action = shown ? 'hide' : 'show';
              return <li key={asset.id}>
                {(!isGm || asset.category !== 'background') && <img src={roomAssetUrl(roomCode, asset.id)} alt={asset.name} width={80} />}
                {isGm && asset.category !== 'background' && <button type="button" disabled={isChangingAssets}
                  onClick={() => void updateAssets(() => changeRoomScene(roomCode, action, asset.id))}>
                  {action === 'show' ? '展示' : '隱藏'}
                </button>}
                {asset.uploaderId && <button type="button" disabled={isChangingAssets}
                  onClick={() => void updateAssets(() => removeRoomAsset(roomCode, asset.id))}>刪除{asset.category === 'background' && `「${asset.name}」`}</button>}
              </li>;
            })}
          </ul>}
        </section>}
      </>}
      dialogs={<>
    {isLeaving && status !== 'ended' && <LeaveGameDialog
      isGm={state.currentUserId === state.room.gmId}
      onCancel={() => setIsLeaving(false)}
      onLeave={() => navigate('/')}
      onEnd={async () => { await leaveRoom(roomCode, isGm); if (isGm) navigate('/game-end', { replace: true, state: { roomCode, isGm } }); else navigate('/', { replace: true }); }}
    />}
    {summaryMember && <LiveCharacterSummary key={summaryMember} code={roomCode} userId={summaryMember} onClose={() => setSummaryMember(null)} />}
      </>}
    />
  );
}

export default [
  { path: '/rooms/:roomCode/game', element: <GameRoomRoute /> },
  { path: '/preview/game-room/gm', element: dataSource === 'api' ? <Navigate to="/" replace /> : <PreviewGameRoom role="gm" /> },
  { path: '/preview/game-room/pl', element: dataSource === 'api' ? <Navigate to="/" replace /> : <PreviewGameRoom role="pl" /> },
  { path: '/preview/game-room/pl2', element: dataSource === 'api' ? <Navigate to="/" replace /> : <PreviewGameRoom role="pl" playerId="room-artist" /> },
] satisfies RouteObject[];
