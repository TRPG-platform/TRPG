import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { GameRoomPreview } from '../../data';
import SettingSwitch from '../room-lobby/gm/SettingSwitch';
import type { PlaySwitch } from '../../data/roomWhispers';

type Player = GameRoomPreview['players'][number];

type PlayerListEntry = Pick<Player, 'id' | 'name' | 'occupation'> & Partial<Pick<Player, 'hp' | 'san'>> & { portraitUrl?: string | null };

type PlayerListProps<Entry extends PlayerListEntry> = {
  gmName?: string;
  gmAvatar?: string | null;
  ownPlayerId?: string;
  onWhisperGm?: () => void;
  damage?: Record<string, number>;
  players: readonly Entry[];
  onWhisper?: (name: string) => void;
  onPreview?: (player: Entry) => void;
  onSelectPlayer?: (player: Entry) => void;
  canSelectPlayer?: (player: Entry) => boolean;
  previewLabel?: string;
  onPreviewLeave?: () => void;
  activePlayer?: string;
  ownPlayerName?: string;
  /** 只有 GM 傳：每位玩家目前所在的場景（顏色圓點＋場景名稱） */
  sceneOf?: (player: Entry) => { name: string; color: string } | undefined;
};

function PlayerAvatar({ url }: { url?: string | null }) {
  return url ? <img className="game-room__avatar" src={url} alt="" /> : <span className="game-room__avatar" aria-hidden="true" />;
}

export function PlayerList<Entry extends PlayerListEntry>({
  gmName,
  gmAvatar,
  ownPlayerId,
  onWhisperGm,
  damage,
  players,
  onWhisper,
  onPreview,
  onPreviewLeave,
  onSelectPlayer,
  canSelectPlayer,
  previewLabel = '能力值',
  activePlayer,
  ownPlayerName,
  sceneOf,
}: PlayerListProps<Entry>) {
  function sceneLine(player: Entry) {
    const scene = sceneOf?.(player);
    return scene && (
      <small className="scene-switch__where" style={{ '--scene-color': scene.color } as CSSProperties}>
        {scene.name}
      </small>
    );
  }
  return (
    <section className="game-room__panel">
      <h2>{gmName ? '跑團列表' : '玩家列表'}</h2>
      <ul className="game-room__players">
        {gmName && (
          <li className="game-room__player">
            <div className="game-room__player-row">
              <PlayerAvatar url={gmAvatar} />
              <span className="game-room__role" data-role="GM">
                GM
              </span>
              <div className="game-room__player-info">
                <strong>{gmName}</strong>
              </div>
              <button
                type="button"
                className="game-room__player-options"
                aria-label={`私訊 ${gmName}`}
                disabled={!onWhisperGm}
                onClick={onWhisperGm}
              >
                私訊
              </button>
            </div>
          </li>
        )}
        {players.map((player) => (
          <li key={player.id} className="game-room__player">
            <div className="game-room__player-row">
              {(onPreview || onSelectPlayer) && (canSelectPlayer?.(player) ?? true) ? (
                <>
                  <button
                    type="button"
                    className="game-room__player-preview"
                    aria-label={`查看 ${player.name} 的${previewLabel}`}
                    aria-expanded={activePlayer === player.name}
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse') onPreview?.(player);
                    }}
                    onPointerLeave={onPreviewLeave}
                    onClick={() => (onSelectPlayer ?? onPreview)?.(player)}
                  >
                    <PlayerAvatar url={player.portraitUrl} />
                    <span className="game-room__role">PL</span>
                    <span className="game-room__player-info">
                      <strong>{player.name}</strong>
                      <small>{player.occupation}</small>
                      {(player.hp !== undefined || player.san !== undefined) && <small>
                        HP {player.hp ?? '—'} · SAN {player.san ?? '—'}
                        {damage?.[player.id] && (
                          <span className="game-room__damage"> −{damage[player.id]}</span>
                        )}
                      </small>}
                      {sceneLine(player)}
                    </span>
                  </button>
                </>
              ) : (
                <>
                  <PlayerAvatar url={player.portraitUrl} />
                  <span className="game-room__role">PL</span>
                  <div className="game-room__player-info">
                    <strong>{player.name}</strong>
                    <small>{player.occupation}</small>
                    {sceneLine(player)}
                  </div>
                </>
              )}
              {(onPreview || onWhisper) && (ownPlayerId ? player.id !== ownPlayerId : player.name !== ownPlayerName) && (
                <button
                  type="button"
                  className="game-room__player-options"
                  aria-label={`私訊 ${player.name}`}
                  disabled={!onWhisper}
                  onClick={() => onWhisper?.(player.id)}
                >
                  私訊
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function RoomSettings({
  room,
  onSwitch,
  canChange = true,
}: {
  room: Pick<GameRoomPreview['room'], 'ruleSystem' | 'settings'>;
  onSwitch: (key: PlaySwitch, value: boolean) => void;
  canChange?: boolean;
}) {
  return (
    <section className="game-room__panel game-room__settings">
      <h2>遊戲設定</h2>
      <div className="game-room__panel-body">
        <p>
          使用規則 <strong>{room.ruleSystem}</strong>
        </p>
        <div className="game-room__switches">
          <SettingSwitch
            label="禁止 PL 使用既有角色（開團時鎖定）"
            isChecked={room.settings.disallowExistingCharacters}
          />
          <SettingSwitch
            label="特效"
            isChecked={room.settings.enableEffects}
            onChange={canChange ? (value) => onSwitch('enableEffects', value) : undefined}
          />
          <SettingSwitch
            label="開放密語頻道（GM → 指定玩家）"
            isChecked={room.settings.allowGmToPlayerWhispers}
            onChange={canChange ? (v) => onSwitch('allowGmToPlayerWhispers', v) : undefined}
          />
          <SettingSwitch
            label="開放密語頻道（玩家 → 玩家）"
            isChecked={room.settings.allowPlayerToPlayerWhispers}
            onChange={canChange ? (v) => onSwitch('allowPlayerToPlayerWhispers', v) : undefined}
          />
        </div>
      </div>
    </section>
  );
}

interface CharacterPanelProps {
  damage?: number;
  onEdit?: () => void;
  character: Pick<GameRoomPreview['character'], 'name' | 'occupation'> & { portraitUrl?: string | null };
  stats: {
    hp: string;
    mp?: string;
    san: string;
    attributes: readonly (readonly [string, number])[];
    skills: readonly (readonly [string, number])[];
    belongings?: Belongings;
    background?: string;
    notes?: string;
  };
}




type Belongings = GameRoomPreview['stats']['belongings'];

/** 角色卡的物品欄位一行一項：去掉每行前後的空格，跳過空行（#85）。 */
function splitLines(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * 可以收合的角色欄區塊，標題右邊有眼睛按鈕：點了用彈出視窗看完整內容（不限高度）。
 * 技能、持有物、背景、備註在欄裡有高度上限，內容多時用這個看全部。
 * 彈出視窗打開時才放內容，避免同一份內容在頁面上出現兩次。
 */
function ViewableSection({ name, summary = name, isOpen, onToggle, children }: {
  name: string;
  summary?: string;
  isOpen?: boolean;
  /** 使用者展開或收起這個區塊 */
  onToggle?: (isOpen: boolean) => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const [isViewing, setIsViewing] = useState(false);
  return (
    <div className="game-room__viewable">
      <details className="game-room__panel" open={isOpen} onToggle={(event) => onToggle?.(event.currentTarget.open)}>
        <summary>{summary}</summary>
        {children}
      </details>
      <button
        ref={openButton}
        type="button"
        className="game-room__memo-icon game-room__view-button"
        aria-label={`查看完整${name}`}
        aria-haspopup="dialog"
        title={`查看完整${name}`}
        onClick={() => {
          setIsViewing(true);
          dialog.current?.showModal();
        }}
      >
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      </button>
      <dialog
        ref={dialog}
        className="game-room__memo-dialog game-room__view-dialog"
        aria-labelledby={titleId}
        onClose={() => {
          setIsViewing(false);
          openButton.current?.focus();
        }}
      >
        <div className="game-room__memo-header">
          <h2 id={titleId}>{summary}</h2>
          <button
            type="button"
            className="game-room__memo-icon"
            aria-label={`關閉${name}`}
            title={`關閉${name}`}
            onClick={() => dialog.current?.close()}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="game-room__memo-dialog-body game-room__full-view" tabIndex={0}>
          {isViewing && children}
        </div>
      </dialog>
    </div>
  );
}

/** 持有物：分武器、物品、特殊物品三段列點；沒有內容的段落不顯示（#85）。 */
/** 技能、持有物、背景、備註一次只展開一個：哪個開著、展開或收起時要通知誰 */
type SectionToggle = { isOpen: boolean; onToggle: (isOpen: boolean) => void };

function BelongingsPanel({ belongings, ...section }: { belongings?: Belongings } & SectionToggle) {
  const groups: [string, string[]][] = belongings
    ? [
        [
          '武器',
          belongings.weapons.map(
            (weapon) =>
              `${weapon.name} · 傷害 ${weapon.damage} · ${weapon.skill} ${weapon.levels.join(' / ')}`,
          ),
        ],
        ['物品', splitLines(belongings.items)],
        ['特殊物品', splitLines(belongings.specialItems)],
      ]
    : [];
  const shownGroups = groups.filter(([, items]) => items.length > 0);

  return (
    <ViewableSection name="持有物" {...section}>
      {shownGroups.length === 0 ? (
        <p className="game-room__panel-body">目前沒有資料</p>
      ) : (
        <div className="game-room__panel-body game-room__belongings" tabIndex={0} aria-label="持有物內容">
          {shownGroups.map(([title, items]) => (
            <section key={title}>
              <h3>{title}</h3>
              <ul>
                {items.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </ViewableSection>
  );
}

export function CharacterPanel({ character, stats, onEdit, damage }: CharacterPanelProps) {
  // 技能、持有物、背景、備註一次只展開一個，一開始展開技能；屬性不在這一組
  const [openSection, setOpenSection] = useState<string | null>('技能');
  const sectionToggle = (name: string): SectionToggle => ({
    isOpen: openSection === name,
    // 被別的區塊關掉時也會收到「收起」，那時已經不是自己開著，不用動
    onToggle: (isOpen) => setOpenSection((current) => (isOpen ? name : current === name ? null : current)),
  });

  return (
    <>
      <section className="game-room__panel">
        <div className="game-room__stat-heading">
          <h2>角色</h2>
          {onEdit && (
            <button type="button" onClick={onEdit} aria-label={`編輯 ${character.name} 的能力值`}>
              編輯能力值
            </button>
          )}
        </div>
        <div className="game-room__panel-body game-room__character">
          <PlayerAvatar url={character.portraitUrl} />
          <div>
            <strong>{character.name}</strong>
            <small>{character.occupation}</small>
          </div>
          <dl>
            <div>
              <dt>HP</dt>
              <dd>
                {stats.hp}
                {damage && <span className="game-room__damage"> −{damage}</span>}
              </dd>
            </div>
            {stats.mp && (
              <div>
                <dt>MP</dt>
                <dd>{stats.mp}</dd>
              </div>
            )}
            <div>
              <dt>SAN</dt>
              <dd>{stats.san}</dd>
            </div>
          </dl>
        </div>
      </section>
      <details className="game-room__panel" open>
        <summary>屬性</summary>
        <dl className="game-room__attributes">
          {stats.attributes.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </details>
      <ViewableSection name="技能" summary={`技能（${stats.skills.length}）`} {...sectionToggle('技能')}>
        <dl className="game-room__skills" tabIndex={0} aria-label="技能列表">
          {/* 同名技能（其他、美術工藝等）會重複，key 加上順序 */}
          {stats.skills.map(([label, value], index) => (
            <div key={`${index}-${label}`}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </ViewableSection>
      <BelongingsPanel belongings={stats.belongings} {...sectionToggle('持有物')} />
      {([['背景', stats.background], ['備註', stats.notes]] as const).map(([label, value]) => (
        <ViewableSection name={label} key={label} {...sectionToggle(label)}>
          {/* 內容很長時在區塊內捲動，不把整欄撐長 */}
          <p className="game-room__panel-body game-room__long-text" tabIndex={0} aria-label={`${label}內容`}>{value?.trim() || '目前沒有資料'}</p>
        </ViewableSection>
      ))}
    </>
  );
}

export function ClueMemo({ storageKey, initialContent, onPersist }: {
  storageKey: string;
  initialContent?: string;
  onPersist?: (content: string) => Promise<void>;
}) {
  const titleId = useId();
  const dialogTitleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const [memo, setMemo] = useState(() => {
    if (onPersist) return initialContent ?? '';
    try {
      return localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  });
  const [draft, setDraft] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // 備忘錄標題的筆：打開視窗就直接編輯
  function openEditor() {
    setSaveError('');
    setDraft(memo ?? '');
    dialog.current?.showModal();
  }

  // 儲存、取消、關閉按鈕、Esc 都走這裡；onClose 會清掉草稿、把焦點放回筆
  function closeEditor() {
    dialog.current?.close();
  }

  async function saveMemo(text: string) {
    if (isSaving) return;
    setSaveError('');
    setIsSaving(true);
    try {
      if (onPersist) await onPersist(text);
      else localStorage.setItem(storageKey, text);
      setMemo(text);
      closeEditor();
    } catch {
      setSaveError('儲存備忘錄失敗，請稍後再試。');
    } finally {
      setIsSaving(false);
    }
  }

  const memoContent = memo?.trim() ? (
    <p className="game-room__memo-text">{memo}</p>
  ) : (
    <p className="game-room__memo-empty">目前沒有備忘錄</p>
  );

  return (
    <section className="game-room__panel game-room__memo" aria-labelledby={titleId}>
      <div className="game-room__memo-header">
        <h2 id={titleId}>備忘錄</h2>
        <button
          ref={openButton}
          type="button"
          className="game-room__memo-icon"
          aria-label="編輯備忘錄"
          aria-haspopup="dialog"
          title="編輯備忘錄"
          onClick={openEditor}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m13.5 6.5 4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20Z" />
          </svg>
        </button>
      </div>
      <div className="game-room__panel-body">
        <div className="game-room__memo-preview">{memoContent}</div>
      </div>
      <dialog
        ref={dialog}
        className="game-room__memo-dialog"
        aria-labelledby={dialogTitleId}
        onClose={() => {
          setDraft(null);
          openButton.current?.focus();
        }}
      >
        <div className="game-room__memo-header">
          <h2 id={dialogTitleId}>備忘錄</h2>
          <div className="game-room__memo-dialog-actions">
            <button
              type="button"
              className="game-room__memo-icon"
              aria-label="關閉備忘錄"
              title="關閉備忘錄"
              onClick={() => dialog.current?.close()}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
        </div>
        {draft !== null && (
          <form
            className="game-room__memo-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveMemo(draft);
            }}
          >
            <textarea
              aria-label="備忘錄內容"
              autoFocus
              // 打開時游標放在最後面，接著原本的內容往下寫
              onFocus={(event) => {
                const end = event.currentTarget.value.length;
                event.currentTarget.setSelectionRange(end, end);
              }}
              maxLength={onPersist ? 5000 : undefined}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <div className="game-room__memo-actions">
              {saveError && <p role="alert">{saveError}</p>}
              <button type="button" onClick={closeEditor}>
                取消
              </button>
              <button type="submit" className="game-room__memo-save" disabled={isSaving}>
                {isSaving ? '儲存中…' : '儲存'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
