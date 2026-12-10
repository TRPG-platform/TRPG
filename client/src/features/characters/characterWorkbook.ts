import {
  ATTRIBUTE_KEYS,
  SKILL_GROUPS,
  WEAPON_SKILLS,
  deriveSheet,
  normalizeRuleData,
  type Character,
} from '@takoyaki/shared';
import { findSkill } from './draft';
import { createXlsx, type XlsxCell, type XlsxSheet } from './xlsx';

// 角色卡的 Excel 版（character-sheet「Export a character」，#108）。
// 內容和列印版（CharacterPrintSheet）相同，衍生數值同樣用 deriveSheet 計算；
// 差別是 Excel 版把輸入的原始點數（初始、調整、職業、興趣、成長）也列出來，方便在試算表裡核對。

const bold = (value: string): XlsxCell => ({ value, bold: true });
const header = (...labels: string[]): XlsxCell[] => labels.map(bold);
const text = (value: string | null | undefined): XlsxCell => (value ? value : null);

export function characterSheets(character: Character): XlsxSheet[] {
  const data = normalizeRuleData(character.ruleData);
  const sheet = deriveSheet(data, character.occupation);
  const { identity, status, backstory, record } = data;

  const identitySheet: XlsxSheet = {
    name: '身分',
    columnWidths: [14, 48],
    rows: [
      header('欄位', '內容'),
      ['姓名', text(character.name) ?? '未命名調查員'],
      ['職業', text(character.occupation)],
      ['職業細節', text(identity.occupationDetail)],
      ['玩家', text(identity.playerName)],
      ['標籤', text(character.tags.join('、'))],
      ['規則', character.ruleSystem],
      ['檔案編號', text(identity.fileNumber)],
      ['建檔日期', text(identity.createdDate)],
      ['學歷', text(identity.education)],
      ['背景年代', text(identity.era)],
      ['性別', text(identity.gender)],
      ['年齡', identity.age],
      ['年齡調整', identity.ageAdjustment],
      ['出生地', text(identity.birthplace)],
      ['居住地', text(identity.residence)],
      ['外表', text(identity.appearance)],
    ],
  };

  const statsSheet: XlsxSheet = {
    name: '數值',
    columnWidths: [14, 10, 10, 10, 10, 10],
    rows: [
      header('屬性', '初始', '調整', '目前', '困難 ½', '極限 ⅕'),
      ...ATTRIBUTE_KEYS.map((key): XlsxCell[] => {
        const input = data.attributes[key];
        const value = sheet.attributes[key];
        return [key, input.initial, input.adjustment, value.current, value.hard, value.extreme];
      }),
      [],
      header('狀態', '目前', '上限'),
      ['HP', status.hp, sheet.maximums.hp],
      ['MP', status.mp, sheet.maximums.mp],
      ['SAN', status.san, sheet.maximums.san],
      ['LUCK', status.luck, sheet.maximums.luck],
      [],
      header('項目', '內容'),
      ['體格', sheet.build],
      ['傷害加成', text(sheet.damageBonus)],
      ['移動力', sheet.move],
      ['傷勢', status.injury],
      ['瘋狂', status.insanity],
      ['瘋狂症狀', text(status.insanitySymptoms)],
    ],
  };

  const skillsSheet: XlsxSheet = {
    name: '技能',
    columnWidths: [10, 14, 14, 8, 8, 8, 8, 8, 8, 8, 10],
    isHeaderFrozen: true,
    rows: [
      header(
        '分組',
        '技能',
        '自訂項目',
        '基礎',
        '職業',
        '興趣',
        '成長',
        '最終',
        '½',
        '⅕',
        '本次使用',
      ),
      ...SKILL_GROUPS.flatMap((group) =>
        group.skills.map((skill): XlsxCell[] => {
          const input = findSkill(data, skill.id);
          const result = sheet.skills[skill.id];
          return [
            group.name,
            skill.name,
            text(input.customName),
            result.base,
            input.occupation,
            input.interest,
            input.growth,
            result.final,
            result.half,
            result.fifth,
            input.usedThisSession ? '✓' : null,
          ];
        }),
      ),
    ],
  };

  const equipmentSheet: XlsxSheet = {
    name: '裝備',
    columnWidths: [16, 12, 8, 8, 8, 10, 10, 8, 8, 8],
    rows: [
      header('武器', '技能', '一般', '困難', '極限', '傷害', '射程', '次數', '裝彈', '故障'),
      ...data.weapons.map((weapon): XlsxCell[] => {
        const skill = WEAPON_SKILLS.find((item) => item.id === weapon.skillId);
        const result = sheet.skills[weapon.skillId];
        return [
          text(weapon.name),
          text(skill?.name),
          result?.final ?? null,
          result?.half ?? null,
          result?.fifth ?? null,
          text(weapon.damage),
          text(weapon.range),
          text(weapon.uses),
          text(weapon.ammo),
          text(weapon.malfunction),
        ];
      }),
      [],
      [bold('攜帶物品'), text(data.belongings)],
      [bold('特殊／魔法物品'), text(data.specialItems)],
    ],
  };

  const storySheet: XlsxSheet = {
    name: '背景與紀錄',
    columnWidths: [20, 40, 16, 20],
    rows: [
      header('背景', '內容'),
      ['思想與信念', text(backstory.beliefs)],
      ['重要之人', text(backstory.significantPeople)],
      ['意義非凡之地', text(backstory.meaningfulLocations)],
      ['寶貴之物', text(backstory.treasuredPossessions)],
      ['特點', text(backstory.traits)],
      ['羈絆', text(backstory.bonds)],
      ['背景故事', text(backstory.story)],
      ['故事小劇場／導入', text(backstory.intro)],
      [],
      header('紀錄', '內容'),
      ['跑過劇本', text(record.scenariosPlayed)],
      ['冒險故事特殊事件', text(record.specialEvents)],
      ['創傷或傷疤', text(record.scars)],
      ['恐懼與狂熱', text(record.phobias)],
      ['第三類接觸', text(record.encounters)],
      ['閱讀的古籍', text(record.tomes)],
      ['已知法術及其使用方法', text(record.spells)],
      [],
      header('人際關係：角色', '玩家', '關係'),
      ...record.relations.map((relation): XlsxCell[] => [
        text(relation.character),
        text(relation.player),
        text(relation.relation),
      ]),
    ],
  };

  return [identitySheet, statsSheet, skillsSheet, equipmentSheet, storySheet];
}

/** 下載角色卡的 .xlsx 檔，檔名是角色名稱。 */
export function downloadCharacterXlsx(character: Character): void {
  const url = URL.createObjectURL(createXlsx(characterSheets(character)));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${(character.name.trim() || '未命名調查員').replace(/[\\/:*?"<>|]/g, '_')}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  // 等瀏覽器開始下載後再釋放
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
