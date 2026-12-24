import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { buildAndDamageBonus, SKILL_GROUPS, type RecordInput } from '@takoyaki/shared';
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

/**
 * GM 玩家卡片的 HP、SAN 標籤和扣血的 −N。
 * HP、SAN 排得下同一行時，−N 放在 SAN 右邊；SAN 被擠到下一行時（例如瀏覽器放大 110%），−N 改接在 HP 後面，
 * 才不會跑到「私訊」按鈕上。是否換行用兩個標籤的上緣位置判斷，卡片寬度改變時重新量。
 * 只在 GM 左欄（.game-room__sidebar）判斷；玩家的跑團列表 HP、SAN 本來就各一行，−N 維持排在 SAN 後面。
 */
function PlayerStats({ hp, san, damage }: { hp?: Player['hp']; san?: Player['san']; damage?: number }) {
  const statsRef = useRef<HTMLElement>(null);
  const [isWrapped, setIsWrapped] = useState(false);
  useLayoutEffect(() => {
    const stats = statsRef.current;
    if (!stats?.closest('.game-room__sidebar')) return;
    const measure = () => {
      const [hpTag, sanTag] = stats.querySelectorAll<HTMLElement>('.game-room__stat');
      setIsWrapped(!!hpTag && !!sanTag && sanTag.offsetTop > hpTag.offsetTop);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stats);
    return () => observer.disconnect();
  }, []);
  const damageTag = damage ? <span className="game-room__damage">−{damage}</span> : null;
  return (
    <small ref={statsRef} className="game-room__stats" data-wrapped={isWrapped || undefined}>
      <span className="game-room__stat">HP {hp ?? '—'}</span>
      {isWrapped && damageTag}
      <span className="game-room__stat">SAN {san ?? '—'}</span>
      {!isWrapped && damageTag}
    </small>
  );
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
  // 自己的角色已經顯示在左邊的角色面板，列表只列其他玩家
  const otherPlayers = players.filter((player) => (ownPlayerId ? player.id !== ownPlayerId : player.name !== ownPlayerName));
  function sceneLine(player: Entry) {
    const scene = sceneOf?.(player);
    return scene && (
      <small className="scene-switch__where" style={{ '--scene-color': scene.color } as CSSProperties}>
        {scene.name}
      </small>
    );
  }
  return (
    <section className="game-room__panel game-room__roster">
      <h2>{gmName ? '跑團列表' : '玩家列表'}</h2>
      <ul className="game-room__players">
        {gmName && (
          <li className="game-room__player game-room__player--gm">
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
        {otherPlayers.map((player) => (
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
                      {(player.hp !== undefined || player.san !== undefined) && (
                        <PlayerStats hp={player.hp} san={player.san} damage={damage?.[player.id]} />
                      )}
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
              {(onPreview || onWhisper) && (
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
      <h2>
        遊戲設定
        <span className="game-room__settings-rule">
          <span className="game-room__visually-hidden">使用規則 </span>
          {room.ruleSystem}
        </span>
      </h2>
      <div className="game-room__panel-body">
        <div className="game-room__switches">
          {/* 開團後後端不接受修改（room-api.ts 回 409），這裡只顯示目前的值：反灰並標「已鎖定」 */}
          <div className="game-room__locked-setting" title="開團時鎖定，遊戲中不能改">
            <SettingSwitch
              label="禁止玩家使用既有角色（已鎖定）"
              isChecked={room.settings.disallowExistingCharacters}
            />
          </div>
          <SettingSwitch
            label="玩家畫面特效"
            isChecked={room.settings.enableEffects}
            onChange={canChange ? (value) => onSwitch('enableEffects', value) : undefined}
          />
          <SettingSwitch
            label="玩家互相私訊"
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
    /** [顯示名稱, 數值, 技能 id]；有 id 時用 id 分類，沒有時用名稱。 */
    skills: readonly (readonly [string, number, string?])[];
    belongings?: Belongings;
    background?: string;
    /** 角色卡「玩家間人際關係」「創傷與禁忌」兩頁的內容，顯示在「經歷」分頁。 */
    record?: RecordInput;
  };
}

/** 長技能名稱只在「／」和「（」前後斷行，例如「心理分析／」「心理治療」，不從詞中間切開。 */
function withBreakHints(label: string): ReactNode {
  return label.split(/(?<=／)|(?=（)/).map((part, index) => (
    <span key={index} className="game-room__skill-name-part">
      {part}
    </span>
  ));
}

type Belongings = GameRoomPreview['stats']['belongings'];

/** 角色卡的物品欄位一行一項：去掉每行前後的空格，跳過空行（#85）。 */
function splitLines(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

type SkillEntry = readonly [string, number, string?];

/** 技能 id、技能名稱 → 分類名稱，照規則模組的 SKILL_GROUPS；對不到的放「其他」。 */
const SKILL_GROUP_BY_ID = new Map(
  SKILL_GROUPS.flatMap((group) => group.skills.map((skill) => [skill.id, group.name] as const)),
);
const SKILL_GROUP_BY_NAME = new Map(
  SKILL_GROUPS.flatMap((group) => group.skills.map((skill) => [skill.name, group.name] as const)),
);
const SKILL_GROUP_ORDER = [...SKILL_GROUPS.map((group) => group.name), '其他'];

/** 依規則模組的分類把技能分組，沒有技能的分類不列出。 */
function groupSkills(skills: readonly SkillEntry[]) {
  const groups = new Map<string, SkillEntry[]>();
  for (const skill of skills) {
    const [name, , id] = skill;
    const group =
      (id !== undefined ? SKILL_GROUP_BY_ID.get(id) : undefined) ??
      SKILL_GROUP_BY_NAME.get(name) ??
      '其他';
    groups.set(group, [...(groups.get(group) ?? []), skill]);
  }
  return SKILL_GROUP_ORDER.flatMap((name) => {
    const items = groups.get(name);
    return items ? [[name, items] as const] : [];
  });
}

/** 可收合的分類（技能、持有物共用），預設展開；捲動時分類標題黏在上方。 */
function CollapsibleGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="game-room__skill-group" open>
      <summary>{title}</summary>
      {children}
    </details>
  );
}

/** 用屬性的 STR＋SIZ 查傷害加值（DB），查不到（屬性缺少或超出表格）時回傳 null。 */
function damageBonusOf(attributes: readonly (readonly [string, number])[]) {
  const value = (label: string) => attributes.find(([name]) => name === label)?.[1];
  const str = value('STR');
  const siz = value('SIZ');
  if (str === undefined || siz === undefined) return null;
  return buildAndDamageBonus(str + siz)?.damageBonus ?? null;
}

/**
 * 在傷害的「+DB」後面標出實際的傷害加值，保留 DB 字樣：
 * 1D3+DB → 1D3+DB(+1D4)、1D3+DB(0)、1D3+DB(-1)。
 * 其他寫法（例如「半DB」）或查不到 DB 時維持原樣。
 */
function withDamageBonus(damage: string, damageBonus: string | null) {
  if (damageBonus === null) return damage;
  return damage.replace(/\+\s*DB\b/i, (match) => `${match}(${damageBonus})`);
}

/**
 * 持有物：分武器、物品、特殊物品三類，樣式和技能一樣；沒有內容的分類不顯示（#85）。
 * 武器傷害的 +DB 用屬性的 STR＋SIZ 查傷害加值帶入。
 */
export function BelongingsList({
  belongings,
  attributes,
}: {
  belongings?: Belongings;
  attributes: readonly (readonly [string, number])[];
}) {
  const damageBonus = damageBonusOf(attributes);
  const weapons = belongings?.weapons ?? [];
  const lists: [string, string[]][] = belongings
    ? [
        ['物品', splitLines(belongings.items)],
        ['特殊物品', splitLines(belongings.specialItems)],
      ]
    : [];
  const shownLists = lists.filter(([, items]) => items.length > 0);

  if (weapons.length === 0 && shownLists.length === 0) {
    return <p className="game-room__panel-body">目前沒有資料</p>;
  }

  return (
    <div className="game-room__skill-groups" aria-label="持有物">
      {weapons.length > 0 && (
        <CollapsibleGroup title="武器">
          <dl className="game-room__skills game-room__weapons">
            {weapons.map((weapon, index) => (
              <div key={`${weapon.name}-${index}`}>
                <dt>
                  {weapon.name}
                  <small>
                    {weapon.skill} · 傷害 {withDamageBonus(weapon.damage, damageBonus)}
                  </small>
                </dt>
                {/* 用這把武器攻擊時的成功率（對應技能的數值） */}
                <dd>
                  <span>命中</span>
                  {weapon.levels[0]}
                </dd>
              </div>
            ))}
          </dl>
        </CollapsibleGroup>
      )}
      {shownLists.map(([title, items]) => (
        <CollapsibleGroup key={title} title={title}>
          <ul className="game-room__skills game-room__items">
            {items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </CollapsibleGroup>
      ))}
    </div>
  );
}

/** 經歷：角色卡「玩家間人際關係」「創傷與禁忌」兩頁，有填的項目才顯示。 */
export function ExperienceList({ record }: { record?: RecordInput }) {
  const relations = (record?.relations ?? []).filter(
    (item) => item.character.trim() || item.player.trim() || item.relation.trim(),
  );
  const texts: [string, string][] = record
    ? [
        ['跑過劇本', record.scenariosPlayed],
        ['冒險故事特殊事件', record.specialEvents],
        ['創傷或傷疤', record.scars],
        ['恐懼與狂熱', record.phobias],
        ['第三類接觸', record.encounters],
        ['閱讀的古籍', record.tomes],
        ['已知法術及其使用方法', record.spells],
      ]
    : [];
  const shownTexts = texts.filter(([, text]) => text.trim());

  if (relations.length === 0 && shownTexts.length === 0) {
    return <p className="game-room__panel-body">目前沒有資料</p>;
  }

  return (
    <div className="game-room__skill-groups" aria-label="經歷">
      {relations.length > 0 && (
        <CollapsibleGroup title="人際關係">
          <ul className="game-room__skills game-room__items game-room__relations">
            {relations.map((item, index) => (
              <li key={index}>
                <strong>
                  {item.character.trim() || '—'}
                  {item.player.trim() && <small>（{item.player.trim()}）</small>}
                </strong>
                {item.relation.trim() && <span>{item.relation.trim()}</span>}
              </li>
            ))}
          </ul>
        </CollapsibleGroup>
      )}
      {shownTexts.map(([title, text]) => (
        <CollapsibleGroup key={title} title={title}>
          <p className="game-room__record-text">{text.trim()}</p>
        </CollapsibleGroup>
      ))}
    </div>
  );
}

/** 技能：依分類可收合、兩欄排列，上方可以搜尋。 */
function SkillList({ skills }: { skills: readonly SkillEntry[] }) {
  const [query, setQuery] = useState('');
  const keyword = query.trim().toLowerCase();
  const shown = keyword
    ? skills.filter(([label]) => label.toLowerCase().includes(keyword))
    : skills;

  return (
    <>
      <div className="game-room__skill-search">
        <input
          type="search"
          value={query}
          placeholder="搜尋技能"
          aria-label="搜尋技能"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="game-room__tab-scroll" tabIndex={0}>
        {shown.length === 0 ? (
          <p className="game-room__panel-body">找不到「{query.trim()}」</p>
        ) : (
          <div className="game-room__skill-groups" aria-label="技能列表">
            {groupSkills(shown).map(([group, items]) => (
              <CollapsibleGroup key={group} title={group}>
                <dl className="game-room__skills">
                  {/* 同一類可能有同名技能（例如兩個「＊特殊駕駛」），key 加上順序 */}
                  {items.map(([label, value], index) => (
                    <div key={`${label}-${index}`}>
                      <dt>{withBreakHints(label)}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </CollapsibleGroup>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

type CharacterTab = 'skills' | 'belongings' | 'background' | 'record';

/** 角色欄下方的分頁：撐滿剩下的高度，內容放不下時在分頁裡捲動。 */
function CharacterTabs({ stats }: { stats: CharacterPanelProps['stats'] }) {
  const [tab, setTab] = useState<CharacterTab>('skills');
  const baseId = useId();
  const tabs: [CharacterTab, string][] = [
    ['skills', `技能（${stats.skills.length}）`],
    ['belongings', '持有物'],
    ['background', '背景'],
    ['record', '經歷'],
  ];

  return (
    <section className="game-room__panel game-room__char-tabs">
      <div className="game-room__tab-list" role="tablist" aria-label="角色資料">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${baseId}-${key}`}
            aria-selected={tab === key}
            aria-controls={`${baseId}-panel`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="game-room__tab-panel"
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-${tab}`}
      >
        {tab === 'skills' ? (
          <SkillList skills={stats.skills} />
        ) : (
          <div className="game-room__tab-scroll" tabIndex={0}>
            {tab === 'belongings' && (
              <BelongingsList belongings={stats.belongings} attributes={stats.attributes} />
            )}
            {tab === 'record' && <ExperienceList record={stats.record} />}
            {tab === 'background' && (
              <p className="game-room__panel-body game-room__tab-text">
                {stats.background?.trim() || '目前沒有資料'}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export function CharacterPanel({ character, stats, onEdit, damage }: CharacterPanelProps) {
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
      {/* 屬性只有 9 項，固定顯示成 3×3，不收合 */}
      <section className="game-room__panel">
        <h2>屬性</h2>
        <dl className="game-room__attributes">
          {stats.attributes.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <CharacterTabs stats={stats} />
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
