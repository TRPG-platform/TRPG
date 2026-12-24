import { ALL_SKILLS } from '@takoyaki/shared';
import { sampleCharacter, sampleRoom } from './mock';

/**
 * 預覽用的完整技能清單：和真實遊戲房一樣列出規則模組的全部技能（照同樣順序，附技能 id）。
 * 沒有成長的技能用基礎值；閃避的基礎值是 DEX 的一半，母語是 EDU。
 * 自訂列（其他語言……）只列出有填名稱或有加點的。
 * customNames 是自訂技能（其他、其他語言……）填的名稱，寫法和真實遊戲房一樣。
 */
function previewSkills(
  dex: number,
  edu: number,
  grown: Record<string, number>,
  customNames: Record<string, string> = {},
) {
  return ALL_SKILLS.flatMap((skill) => {
    const base =
      skill.base === 'DEX_HALF' ? Math.floor(dex / 2) : skill.base === 'EDU' ? edu : skill.base;
    const customName = customNames[skill.id];
    const isTrained = grown[skill.id] !== undefined;
    // 和真實遊戲房同一套規則：自訂列沒填名稱也沒加點就不列出（母語除外）。
    if (skill.custom && !customName && !isTrained && skill.id !== 'native-language') return [];
    const label = !skill.custom
      ? skill.name
      : customName
        ? `${skill.name}（${customName}）`
        : isTrained
          ? `${skill.name}（未填）`
          : skill.name;
    return [[label, grown[skill.id] ?? base, skill.id] as const];
  });
}

const sampleSkills = previewSkills(
  55,
  75,
  {
    'library-use': 70,
    listen: 50,
    psychology: 60,
    'spot-hidden': 65,
    history: 65,
    'other-language-1': 41,
    'special-knowledge-1': 21,
  },
  { 'other-language-1': '拉丁文', 'native-language': '中文' },
);

const sampleBelongings = {
        weapons: [
          { name: '鬥毆', damage: '1D3+DB', skill: '鬥毆', levels: [25, 12, 5] },
          { name: '自動手槍', damage: '1D8', skill: '手槍', levels: [40, 20, 8] },
        ] as { name: string; damage: string; skill: string; levels: [number, number, number] }[],
        items: '懷錶（停在十一點十二分）\n樂譜夾、鋼筆、手帕\n\n旅館鑰匙 302 號房',
        specialItems: '',
      };

// 遊戲房「經歷」分頁的範例：角色卡「玩家間人際關係」「創傷與禁忌」兩頁，只填一部分，沒填的不顯示
const sampleRecord = {
  relations: [{ character: '切裡', player: '小明', relation: '大學同學，欠他一個人情' }],
  scenariosPlayed: '白雪之下',
  specialEvents: '',
  scars: '左手背有一道被玻璃割傷的疤',
  phobias: '幽閉恐懼症',
  encounters: '',
  tomes: '《死靈之書》殘頁（只讀過三頁）',
  spells: '',
};

export function createGameRoomPreview() {
  return {
    room: {
      ...structuredClone(sampleRoom),
      status: 'playing' as const,
      settings: {
        ...sampleRoom.settings,
        disallowExistingCharacters: true,
        disallowPlayerUploads: true,
      },
    },
    character: structuredClone(sampleCharacter),
    scene: '夜晚的圖書館',
    players: [
      {
        id: 'room-artist',
        name: '切裡',
        occupation: '藝術家',
        hp: '11/12',
        san: '61/70',
        values: [45, 65, 60, 65, 70, 60, 50, 65, 55],
        skills: previewSkills(65, 65, { art: 70, 'spot-hidden': 55, psychology: 45 }),
      },
      {
        ...sampleCharacter,
        hp: '50/50',
        san: '70/73',
        values: [50, 55, 60, 70, 65, 70, 50, 75, 70],
        skills: sampleSkills,
      },
      {
        id: 'room-singer',
        name: '補路貝瑞',
        occupation: '歌手',
        hp: '10/10',
        san: '56/60',
        values: [40, 70, 50, 65, 75, 60, 50, 60, 65],
        skills: previewSkills(70, 60, { acting: 75, listen: 60, charm: 55 }),
      },
      {
        id: 'room-medic',
        name: '波太透',
        occupation: '軍醫',
        hp: '12/13',
        san: '65/70',
        values: [60, 55, 65, 70, 50, 65, 65, 75, 55],
        skills: previewSkills(55, 75, { medicine: 75, 'first-aid': 70, 'spot-hidden': 50 }),
      },
    ].map(({ id, name, occupation, hp, san, values, skills }) => ({
      id,
      name,
      occupation,
      hp,
      mp: `${Math.floor(values[5] / 5)}/${Math.floor(values[5] / 5)}`,
      san,
      skills,
      belongings: id === sampleCharacter.id ? sampleBelongings : undefined,
      record: id === sampleCharacter.id ? sampleRecord : undefined,
      attributes: ['STR', 'DEX', 'CON', 'INT', 'APP', 'POW', 'SIZ', 'EDU', '幸運'].map(
        (label, index) => [label, values[index]] as const,
      ),
    })),
    stats: {
      hp: '50/50',
      san: '70/73',
      attributes: [
        ['STR', 50],
        ['DEX', 55],
        ['CON', 60],
        ['INT', 70],
        ['APP', 65],
        ['POW', 70],
        ['SIZ', 50],
        ['EDU', 75],
        ['幸運', 70],
      ] as const,
      skills: sampleSkills,
      belongings: sampleBelongings,
      record: sampleRecord,
    },
    rolls: ['1D100 ≤ 75 → 34　成功', '1D100 ≤ 60 → 88　失敗'],
    clues: ['圖書館的借閱紀錄', '破損書頁（疑似儀式）'],
  };
}

export type GameRoomPreview = ReturnType<typeof createGameRoomPreview>;
