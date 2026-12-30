import {
  ALL_SKILLS,
  ATTRIBUTE_KEYS,
  createBlankRuleData,
  deriveSheet,
  type PercentileRuleData,
  type WeaponInput,
} from '@takoyaki/shared';
import type { CharacterChanges } from '../../data/characterApi';

// 範例角色：給第一次玩的人直接選用，選一張就複製成自己的角色。
// 人物和故事都是自製的；完整的對照表在 docs/planning/example-characters.md，改這裡要一起改。
// 型別從 characterApi 引入，不用 data/characters.ts：那邊會讀 Vite 的環境變數，Node 測試載不進來。

type SkillPoints = [id: string, occupation: number, interest: number, customName?: string];

export interface ExampleCharacter {
  id: string;
  name: string;
  occupation: string;
  occupationDetail?: string;
  /** 一句話說明擅長什麼。 */
  role: string;
  age: number;
  gender: string;
  education: string;
  birthplace: string;
  residence: string;
  appearance: string;
  /** 依 ATTRIBUTE_KEYS 的順序：STR、CON、DEX、APP、POW、INT、SIZ、EDU、LUCK。 */
  attributes: number[];
  skills: SkillPoints[];
  weapons: WeaponInput[];
  belongings: string;
  specialItems: string;
  beliefs: string;
  significantPeople: string;
  meaningfulLocations: string;
  treasuredPossessions: string;
  traits: string;
  bonds: string;
  /** 給新手的提示，放在背景故事最前面。 */
  howToPlay: string;
  story: string;
  intro: string;
}

const weapon = (name: string, skillId: string, damage: string): WeaponInput => ({
  name,
  skillId,
  damage,
  range: '近身',
  uses: '1',
  ammo: '-',
  malfunction: '-',
});

export const EXAMPLE_CHARACTERS: ExampleCharacter[] = [
  {
    id: 'librarian',
    name: '溫書晴',
    occupation: '圖書館員',
    role: '查資料、解讀文件',
    age: 26,
    gender: '女',
    education: '大學圖書資訊學系',
    birthplace: '台南',
    residence: '台北',
    appearance: '戴細框圓眼鏡，頭髮鬆鬆地挽在腦後，常抱著一本舊書。',
    attributes: [40, 50, 60, 50, 60, 70, 50, 80, 55],
    skills: [
      ['library-use', 55, 0],
      ['spot-hidden', 40, 0],
      ['history', 55, 0],
      ['computer-use', 50, 0],
      ['other-language-1', 54, 0, '英文'],
      ['occult', 46, 0],
      ['credit-rating', 20, 0],
      ['psychology', 0, 40],
      ['persuade', 0, 40],
      ['stealth', 0, 30],
      ['listen', 0, 30],
    ],
    weapons: [weapon('手電筒', 'brawl', '1D4+DB')],
    belongings: '筆記本和筆\n手機\n手電筒\n放大鏡',
    specialItems: '夾著陌生字條的舊書',
    beliefs: '答案一定寫在某個地方，只是還沒被翻到。',
    significantPeople: '教溫書晴認字的外婆。',
    meaningfulLocations: '外婆家頂樓的小書房。',
    treasuredPossessions: '外婆留下的銅製書籤。',
    traits: '緊張時會小聲唸出看到的字。',
    bonds: '常幫江以恆查舊報紙。',
    howToPlay:
      '你擅長找資料。看到書、文件、電腦或看不懂的文字時，就說你想查查看。你力氣小，遇到危險先躲到隊友後面。',
    story: '溫書晴在市立圖書館整理舊書，某天在一本沒人借過的書裡發現一張字條，上面寫著自己的名字。',
    intro: '字條背面的墨水，昨天還是乾的，今天卻暈開了。',
  },
  {
    id: 'detective',
    name: '江以恆',
    occupation: '私家偵探',
    role: '搜索現場、跟蹤',
    age: 38,
    gender: '男',
    education: '大學法律系肄業',
    birthplace: '基隆',
    residence: '台北',
    appearance: '黑髮微亂，米色風衣配著鬆開的領帶，手上常拿著筆記本。',
    attributes: [50, 50, 70, 40, 50, 80, 60, 60, 50],
    skills: [
      ['spot-hidden', 45, 0],
      ['track', 50, 0],
      ['stealth', 40, 0],
      ['psychology', 45, 0],
      ['listen', 35, 0],
      ['locksmith', 30, 20],
      ['credit-rating', 15, 0],
      ['fast-talk', 0, 45],
      ['photography', 0, 35],
      ['drive-auto', 0, 30],
      ['dodge', 0, 15],
      ['brawl', 0, 15],
    ],
    weapons: [weapon('伸縮警棍', 'brawl', '1D6+DB')],
    belongings: '相機\n開鎖工具\n手電筒\n伸縮警棍',
    specialItems: '一張沒破案的失蹤者照片',
    beliefs: '人會說謊，現場不會。',
    significantPeople: '三年前失蹤的委託人。',
    meaningfulLocations: '港口邊的小事務所。',
    treasuredPossessions: '失蹤者的照片。',
    traits: '坐下前一定先看出口在哪裡。',
    bonds: '欠顧念安一次救命的人情。',
    howToPlay:
      '你擅長找線索。進到新的地方，就說你想搜索哪裡；覺得有人說謊，也可以說你想觀察對方。你不擅長討人喜歡，需要拉攏別人時請隊友幫忙。',
    story:
      '江以恆什麼案子都接，只有一件一直沒有破：委託人在付完訂金的隔天失蹤，家裡的門從裡面反鎖。',
    intro: '今天早上，事務所收到一封信，筆跡和失蹤的委託人一模一樣。',
  },
  {
    id: 'doctor',
    name: '顧念安',
    occupation: '醫生',
    role: '治療、判斷傷勢',
    age: 36,
    gender: '男',
    education: '醫學系',
    birthplace: '台中',
    residence: '新北',
    appearance: '一頭俐落短髮，白袍上掛著聽診器，說話慢而清楚。',
    attributes: [40, 50, 50, 60, 70, 60, 50, 80, 60],
    skills: [
      ['first-aid', 45, 0],
      ['medicine', 64, 0],
      ['psychology', 50, 0],
      ['pharmacy', 49, 0],
      ['persuade', 40, 0],
      ['biology', 39, 0],
      ['credit-rating', 33, 0],
      ['spot-hidden', 0, 25],
      ['listen', 0, 30],
      ['psychoanalysis', 0, 39],
      ['drive-auto', 0, 26],
    ],
    weapons: [weapon('雨傘', 'brawl', '1D4+DB')],
    belongings: '急救包\n筆燈\n常用藥品\n雨傘',
    specialItems: '停在凌晨三點的手錶',
    beliefs: '只要還有呼吸，就還有機會。',
    significantPeople: '帶顧念安入行的老師。',
    meaningfulLocations: '第一次值夜班的急診室。',
    treasuredPossessions: '老師送的手錶。',
    traits: '越緊急，說話越慢。',
    bonds: '和石定遠在火場外一起救過人。',
    howToPlay:
      '你擅長救人。隊友受傷時，就說你要幫忙急救；看到傷口、屍體或藥物，也可以說你想檢查。你比其他人冷靜，但不擅長打架。',
    story:
      '顧念安在急診室工作十年。某個夜班，一名病人清醒後說出了只有顧念安知道的事，天亮後病床卻空了。',
    intro: '那一晚之後，手錶就停在凌晨三點，修了三次都沒有用。',
  },
  {
    id: 'firefighter',
    name: '石定遠',
    occupation: '消防隊員',
    role: '體力活、保護隊友',
    age: 31,
    gender: '男',
    education: '高中畢業，消防專業訓練',
    birthplace: '花蓮',
    residence: '桃園',
    appearance: '肩膀很寬，深藍色短袖配消防褲，笑起來讓人安心。',
    attributes: [80, 70, 60, 50, 50, 50, 60, 40, 55],
    skills: [
      ['climb', 45, 0],
      ['first-aid', 30, 0],
      ['brawl', 35, 0],
      ['axe', 35, 0],
      ['mechanical-repair', 40, 0],
      ['dodge', 20, 0],
      ['jump', 20, 0],
      ['credit-rating', 15, 0],
      ['spot-hidden', 0, 25],
      ['listen', 0, 30],
      ['swim', 0, 30],
      ['drive-auto', 0, 15],
    ],
    weapons: [weapon('空手', 'brawl', '1D3+DB'), weapon('消防斧', 'axe', '1D8+DB')],
    belongings: '繩索\n工作手套\n頭燈\n消防斧',
    specialItems: '燒黑一角的平安符',
    beliefs: '先把人帶出來，其他的之後再說。',
    significantPeople: '同隊的學長。',
    meaningfulLocations: '老家後面的溪邊。',
    treasuredPossessions: '媽媽求來的平安符。',
    traits: '走進任何房間都會先找滅火器。',
    bonds: '把顧念安當成最可靠的夥伴。',
    howToPlay:
      '你擅長動手。門打不開、東西搬不動、需要爬上去，或隊友有危險時，就說你來處理。讀資料和推理可以交給隊友。',
    story:
      '石定遠曾在一場大火裡聽見小孩的哭聲，衝進去卻沒有找到人。報告上寫著：那棟樓早就沒有人住。',
    intro: '最近半夜，石定遠又聽見了同樣的哭聲。',
  },
  {
    id: 'magician',
    name: '白星瀾',
    occupation: '藝人',
    occupationDetail: '街頭魔術師',
    role: '和人打交道、轉移注意力',
    age: 24,
    gender: '女',
    education: '表演藝術科',
    birthplace: '高雄',
    residence: '四處巡演',
    appearance: '銀白色短髮挑染一撮藍色，手上隨時轉著一張撲克牌。',
    attributes: [40, 50, 70, 80, 60, 60, 50, 50, 60],
    skills: [
      ['charm', 50, 0],
      ['fast-talk', 60, 0],
      ['acting', 55, 0],
      ['sleight-of-hand', 50, 0],
      ['psychology', 30, 10],
      ['credit-rating', 15, 0],
      ['listen', 0, 30],
      ['spot-hidden', 0, 25],
      ['stealth', 0, 30],
      ['disguise', 0, 25],
    ],
    weapons: [weapon('魔術手杖', 'brawl', '1D4+DB')],
    belongings: '撲克牌\n魔術手杖\n打火機\n小型藍牙喇叭',
    specialItems: '兩面都是正面的硬幣',
    beliefs: '觀眾看哪裡，由我決定。',
    significantPeople: '教白星瀾變魔術的師父。',
    meaningfulLocations: '第一次表演的夜市。',
    treasuredPossessions: '師父的硬幣。',
    traits: '說謊時反而笑得最自然。',
    bonds: '常請溫書晴幫忙找老魔術書。',
    howToPlay:
      '你擅長和人說話。想打聽消息、哄人幫忙，或引開別人的注意時，就說你想怎麼跟對方說。你手很巧，也可以偷偷拿走小東西。',
    story: '白星瀾的師父在一次「消失」表演後，真的再也沒有出現，舞台上只留下一枚硬幣。',
    intro: '昨晚表演結束，帽子裡多了一枚一模一樣的硬幣。',
  },
];

/** 範例角色的完整規則資料；目前 HP、MP 是上限，SAN 等於 POW。 */
export function exampleRuleData(example: ExampleCharacter): PercentileRuleData {
  const data = createBlankRuleData();
  ATTRIBUTE_KEYS.forEach((key, index) => {
    data.attributes[key].initial = example.attributes[index]!;
  });
  data.skills = example.skills.map(([id, occupation, interest, customName]) => ({
    id,
    occupation,
    interest,
    growth: 0,
    usedThisSession: false,
    ...(customName ? { customName } : {}),
  }));
  data.identity = {
    ...data.identity,
    occupationDetail: example.occupationDetail ?? '',
    education: example.education,
    era: '現代',
    gender: example.gender,
    age: example.age,
    birthplace: example.birthplace,
    residence: example.residence,
    appearance: example.appearance,
  };
  data.weapons = structuredClone(example.weapons);
  data.belongings = example.belongings;
  data.specialItems = example.specialItems;
  data.backstory = {
    beliefs: example.beliefs,
    significantPeople: example.significantPeople,
    meaningfulLocations: example.meaningfulLocations,
    treasuredPossessions: example.treasuredPossessions,
    traits: example.traits,
    bonds: example.bonds,
    story: `【怎麼玩】${example.howToPlay}\n\n${example.story}`,
    intro: example.intro,
  };
  const { maximums } = deriveSheet(data, example.occupation);
  data.status.hp = maximums.hp;
  data.status.mp = maximums.mp;
  data.status.san = data.attributes.POW.initial;
  data.status.luck = data.attributes.LUCK.initial;
  return data;
}

/** 建立角色要送出的內容（立繪由呼叫端另外放）。每次都是新的一份，改了不會影響範例。 */
export function exampleChanges(example: ExampleCharacter): CharacterChanges {
  return {
    name: example.name,
    occupation: example.occupation,
    portraitUrl: null,
    tags: ['現代', '範例角色'],
    ruleData: exampleRuleData(example) as unknown as Record<string, unknown>,
    updatedAt: '',
  };
}

/** 最終值最高的幾項技能，例如「偵察 70」。信用評級代表經濟狀況，不列。 */
export function topSkills(example: ExampleCharacter, count = 4): string[] {
  const { skills } = deriveSheet(exampleRuleData(example), example.occupation);
  return example.skills
    .filter(([id]) => id !== 'credit-rating')
    .map(([id, , , customName]) => ({
      name: customName ?? ALL_SKILLS.find((skill) => skill.id === id)?.name ?? id,
      final: skills[id]?.final ?? 0,
    }))
    .sort((a, b) => b.final - a.final)
    .slice(0, count)
    .map(({ name, final }) => `${name} ${final}`);
}
