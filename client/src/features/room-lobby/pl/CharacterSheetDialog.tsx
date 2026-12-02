import {
  ALL_SKILLS,
  ATTRIBUTE_KEYS,
  deriveSheet,
  normalizeRuleData,
  type AttributeKey,
  type Character,
} from '@takoyaki/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { getLobbyCharacterSheet } from '../../../data/roomLobby';
import LobbyDialog from '../components/LobbyDialog';
import './CharacterSheetDialog.css';

// 大廳「查看角色卡」：本次選擇角色的完整角色卡，只能看不能改。
// 數值用 shared 的 deriveSheet 計算（和角色卡頁同一套規則）；要修改請到「我的角色」頁。
// 每一區都顯示，沒填的寫「尚未填寫」；欄位名稱和「我的角色」頁的分頁一致。

const ATTRIBUTE_NAMES: Record<AttributeKey, string> = {
  STR: '力量',
  CON: '體質',
  DEX: '敏捷',
  APP: '外貌',
  POW: '意志',
  INT: '智力',
  SIZ: '體型',
  EDU: '教育',
  LUCK: '幸運',
};

const SKILL_NAMES = new Map(ALL_SKILLS.map((skill) => [skill.id, skill.name]));

interface CharacterSheetDialogProps {
  characterId: string;
  onClose: () => void;
}

export default function CharacterSheetDialog({ characterId, onClose }: CharacterSheetDialogProps) {
  const [character, setCharacter] = useState<Character | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getLobbyCharacterSheet(characterId, controller.signal)
      .then(setCharacter)
      .catch(() => {
        if (!controller.signal.aborted) setHasError(true);
      });
    return () => controller.abort();
  }, [characterId]);

  return (
    <LobbyDialog title="角色卡" onClose={onClose}>
      {hasError && <p className="character-sheet__message">讀取角色卡失敗，請稍後再試。</p>}
      {!hasError && !character && (
        <p className="character-sheet__message" role="status">
          讀取角色卡中…
        </p>
      )}
      {character && <SheetBody character={character} />}
    </LobbyDialog>
  );
}

const EMPTY = '尚未填寫';

/** 一個文字欄位：有填顯示內容，沒填顯示「尚未填寫」（淡色）。 */
function Field({ label, value }: { label: string; value: string }) {
  const text = value.trim();
  return (
    <div className="character-sheet__field">
      <h5>{label}</h5>
      <p className={text ? undefined : 'character-sheet__empty'}>{text || EMPTY}</p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h4 className="character-sheet__section-title">{title}</h4>
      {children}
    </section>
  );
}

function SheetBody({ character }: { character: Character }) {
  const data = normalizeRuleData(character.ruleData);
  const sheet = deriveSheet(data, character.occupation);
  const { identity, status, backstory, record } = data;

  const gauges = [
    { label: 'HP', current: status.hp, max: sheet.maximums.hp },
    { label: 'MP', current: status.mp, max: sheet.maximums.mp },
    { label: 'SAN', current: status.san, max: sheet.maximums.san },
    { label: 'LUCK', current: status.luck, max: sheet.maximums.luck },
  ];

  // 只列有分配點數的技能，最終值高的排前面
  const skills = data.skills
    .map((input) => ({
      id: input.id,
      name: input.customName || SKILL_NAMES.get(input.id) || input.id,
      value: sheet.skills[input.id],
    }))
    .filter((skill) => skill.value?.trained)
    .sort((a, b) => b.value.final - a.value.final);

  const profile: [string, string][] = [
    ['年齡', identity.age ? `${identity.age} 歲` : ''],
    ['性別', identity.gender],
    ['出生地', identity.birthplace],
    ['居住地', identity.residence],
    ['時代', identity.era],
  ];

  return (
    <div className="character-sheet">
      <header className="character-sheet__head">
        {character.portraitUrl ? (
          <img className="character-sheet__portrait" src={character.portraitUrl} alt="" />
        ) : (
          <span className="character-sheet__portrait" aria-hidden="true" />
        )}
        <div className="character-sheet__identity">
          <h3 className="character-sheet__name">{character.name || '未命名調查員'}</h3>
          <p className="character-sheet__occupation">
            {character.occupation || '未設定職業'}
            {identity.occupationDetail && `・${identity.occupationDetail}`}
          </p>
          <dl className="character-sheet__profile">
            {profile.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className={value ? undefined : 'character-sheet__empty'}>{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <Section title="狀態">
        <ul className="character-sheet__gauges">
          {gauges.map((gauge) => (
            <li key={gauge.label} className="character-sheet__gauge">
              <span>{gauge.label}</span>
              <b>
                {gauge.current}
                <small> / {gauge.max}</small>
              </b>
            </li>
          ))}
        </ul>
        <p className="character-sheet__condition">
          傷勢：{status.injury} ・ 瘋狂：{status.insanity}
          {status.insanitySymptoms.trim() && ` ・ 瘋狂症狀：${status.insanitySymptoms}`}
        </p>
      </Section>

      <Section title="屬性">
        <ul className="character-sheet__attributes">
          {ATTRIBUTE_KEYS.map((key) => {
            const value = sheet.attributes[key];
            return (
              <li key={key} className="character-sheet__attribute">
                <span>{ATTRIBUTE_NAMES[key]}</span>
                <b>{value.current}</b>
                <small>
                  {value.hard}／{value.extreme}
                </small>
              </li>
            );
          })}
        </ul>
        <p className="character-sheet__derived">
          傷害加值 {sheet.damageBonus ?? '—'} ・ 體格 {sheet.build ?? '—'} ・ 移動 {sheet.move}
        </p>
      </Section>

      <Section title="技能">
        {skills.length > 0 ? (
          <ul className="character-sheet__skills">
            {skills.map((skill) => (
              <li key={skill.id} className="character-sheet__skill">
                <span>{skill.name}</span>
                <b>{skill.value.final}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="character-sheet__empty">尚未分配技能點數</p>
        )}
      </Section>

      <Section title="攻擊方式（武器）">
        {data.weapons.length > 0 ? (
          <div className="character-sheet__table-wrap">
            <table className="character-sheet__table">
              <thead>
                <tr>
                  <th scope="col">武器</th>
                  <th scope="col">使用技能</th>
                  <th scope="col">正常／困難／極限</th>
                  <th scope="col">傷害</th>
                  <th scope="col">範圍</th>
                  <th scope="col">次數</th>
                  <th scope="col">裝彈</th>
                  <th scope="col">故障</th>
                </tr>
              </thead>
              <tbody>
                {data.weapons.map((weapon, index) => {
                  const skill = weapon.skillId ? sheet.skills[weapon.skillId] : undefined;
                  return (
                    <tr key={index}>
                      <td>{weapon.name || '—'}</td>
                      <td>{SKILL_NAMES.get(weapon.skillId) ?? '—'}</td>
                      <td>{skill ? `${skill.final}／${skill.half}／${skill.fifth}` : '—'}</td>
                      <td>{weapon.damage || '—'}</td>
                      <td>{weapon.range || '—'}</td>
                      <td>{weapon.uses || '—'}</td>
                      <td>{weapon.ammo || '—'}</td>
                      <td>{weapon.malfunction || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="character-sheet__empty">尚未登記武器</p>
        )}
      </Section>

      <Section title="攜帶物品">
        <div className="character-sheet__fields">
          <Field label="攜帶物品" value={data.belongings} />
          <Field label="特殊／魔法物品" value={data.specialItems} />
        </div>
      </Section>

      <Section title="角色背景">
        <div className="character-sheet__fields">
          <Field label="外貌" value={identity.appearance} />
          <Field label="思想與信念" value={backstory.beliefs} />
          <Field label="重要之人" value={backstory.significantPeople} />
          <Field label="意義非凡之地" value={backstory.meaningfulLocations} />
          <Field label="寶貴之物" value={backstory.treasuredPossessions} />
          <Field label="特點" value={backstory.traits} />
          <Field label="羈絆" value={backstory.bonds} />
        </div>
        <div className="character-sheet__fields character-sheet__fields--wide">
          <Field label="背景故事" value={backstory.story} />
          <Field label="故事小劇場／導入" value={backstory.intro} />
        </div>
      </Section>

      <Section title="經歷紀錄">
        <h5 className="character-sheet__sub-title">玩家間人際關係</h5>
        {record.relations.length > 0 ? (
          <ul className="character-sheet__relations">
            {record.relations.map((relation, index) => (
              <li key={index}>
                <b>{relation.character || '—'}</b>
                {relation.player && <span>（{relation.player}）</span>}
                <span>：{relation.relation || '—'}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="character-sheet__empty">{EMPTY}</p>
        )}
        <div className="character-sheet__fields">
          <Field label="跑過劇本" value={record.scenariosPlayed} />
          <Field label="冒險故事特殊事件" value={record.specialEvents} />
          <Field label="創傷或傷疤" value={record.scars} />
          <Field label="恐懼與狂熱" value={record.phobias} />
          <Field label="第三類接觸" value={record.encounters} />
          <Field label="閱讀的古籍" value={record.tomes} />
        </div>
        <div className="character-sheet__fields character-sheet__fields--wide">
          <Field label="已知法術及其使用方法" value={record.spells} />
        </div>
      </Section>

      <p className="character-sheet__note">要修改角色，請到「我的角色」頁編輯。</p>
    </div>
  );
}
