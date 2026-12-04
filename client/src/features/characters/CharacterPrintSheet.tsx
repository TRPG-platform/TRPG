import {
  ATTRIBUTE_KEYS,
  SKILL_GROUPS,
  WEAPON_SKILLS,
  deriveSheet,
  normalizeRuleData,
  type Character,
} from '@takoyaki/shared';
import { createPortal } from 'react-dom';
import { findSkill } from './draft';
import './CharacterPrintSheet.css';

/** 有填才印的長文字欄位：[標題, 內容]。 */
type TextField = [label: string, text: string];

/** 只印有填的欄位；整段都沒填時印「（未填寫）」，除非同一段已經有別的內容（hasOtherContent）。 */
function TextFields({
  fields,
  hasOtherContent = false,
}: {
  fields: TextField[];
  hasOtherContent?: boolean;
}) {
  const filled = fields.filter(([, text]) => text.trim() !== '');
  if (filled.length === 0) {
    return hasOtherContent ? null : <p className="print-sheet__empty">（未填寫）</p>;
  }
  return (
    <dl className="print-sheet__texts">
      {filled.map(([label, text]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * 列印版角色卡（character-sheet「Export a character」，#108）。
 * 畫面上看不到；按「匯出 PDF」時才放進 <body>，配合 CharacterPrintSheet.css 的 @media print，
 * 列印時只印這張，使用者在列印視窗選「另存為 PDF」就能存成 PDF。
 * 印的是已存檔的角色卡，衍生數值用共用的 deriveSheet 計算，和編輯器顯示的一樣。
 */
export default function CharacterPrintSheet({ character }: { character: Character }) {
  const data = normalizeRuleData(character.ruleData);
  const sheet = deriveSheet(data, character.occupation);
  const { identity, status, backstory, record } = data;
  const value = (text: string | number | null) =>
    text === null || text === '' ? '—' : String(text);

  return createPortal(
    <article className="print-sheet" aria-hidden="true">
      <header className="print-sheet__header">
        <div>
          <p className="print-sheet__eyebrow">TAKOYAKI 調查員檔案 · {character.ruleSystem}</p>
          <h1>{character.name || '未命名調查員'}</h1>
          <p className="print-sheet__subtitle">
            {value(character.occupation)}
            {identity.occupationDetail && `（${identity.occupationDetail}）`} · 玩家{' '}
            {value(identity.playerName)}
          </p>
          {character.tags.length > 0 && (
            <p className="print-sheet__tags">{character.tags.join('、')}</p>
          )}
        </div>
        {character.portraitUrl && (
          <img className="print-sheet__portrait" src={character.portraitUrl} alt="" />
        )}
      </header>

      <section>
        <h2>身分</h2>
        <dl className="print-sheet__grid print-sheet__grid--4">
          {(
            [
              ['檔案編號', identity.fileNumber],
              ['建檔日期', identity.createdDate],
              ['學歷', identity.education],
              ['背景年代', identity.era],
              ['性別', identity.gender],
              ['年齡', identity.age],
              ['出生地', identity.birthplace],
              ['居住地', identity.residence],
            ] as const
          ).map(([label, text]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value(text)}</dd>
            </div>
          ))}
        </dl>
        {identity.appearance && <p className="print-sheet__note">外表：{identity.appearance}</p>}
      </section>

      <section>
        <h2>屬性</h2>
        <table className="print-sheet__table print-sheet__attributes">
          <thead>
            <tr>
              <th>屬性</th>
              {ATTRIBUTE_KEYS.map((key) => (
                <th key={key}>{key}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>一般</th>
              {ATTRIBUTE_KEYS.map((key) => (
                <td key={key}>{sheet.attributes[key].current}</td>
              ))}
            </tr>
            <tr>
              <th>困難 ½</th>
              {ATTRIBUTE_KEYS.map((key) => (
                <td key={key}>{sheet.attributes[key].hard}</td>
              ))}
            </tr>
            <tr>
              <th>極限 ⅕</th>
              {ATTRIBUTE_KEYS.map((key) => (
                <td key={key}>{sheet.attributes[key].extreme}</td>
              ))}
            </tr>
          </tbody>
        </table>

        <dl className="print-sheet__grid print-sheet__grid--4">
          <div>
            <dt>HP</dt>
            <dd>
              {status.hp} / {sheet.maximums.hp}
            </dd>
          </div>
          <div>
            <dt>MP</dt>
            <dd>
              {status.mp} / {sheet.maximums.mp}
            </dd>
          </div>
          <div>
            <dt>SAN</dt>
            <dd>
              {status.san} / {sheet.maximums.san}
            </dd>
          </div>
          <div>
            <dt>LUCK</dt>
            <dd>
              {status.luck} / {sheet.maximums.luck}
            </dd>
          </div>
          <div>
            <dt>體格</dt>
            <dd>{value(sheet.build)}</dd>
          </div>
          <div>
            <dt>傷害加成</dt>
            <dd>{value(sheet.damageBonus)}</dd>
          </div>
          <div>
            <dt>移動力</dt>
            <dd>{sheet.move}</dd>
          </div>
          <div>
            <dt>傷勢／瘋狂</dt>
            <dd>
              {status.injury}／{status.insanity}
            </dd>
          </div>
        </dl>
        {status.insanitySymptoms && (
          <p className="print-sheet__note">瘋狂症狀：{status.insanitySymptoms}</p>
        )}
      </section>

      <section>
        <h2>
          技能 <small>（粗體為有加點的技能；數值為 一般 / ½ / ⅕）</small>
        </h2>
        <div className="print-sheet__skills">
          {SKILL_GROUPS.map((group) => (
            <div key={group.id} className="print-sheet__skill-group">
              <h3>{group.name}</h3>
              <ul>
                {group.skills.map((skill) => {
                  const result = sheet.skills[skill.id];
                  const input = findSkill(data, skill.id);
                  return (
                    <li key={skill.id} className={result.trained ? 'is-trained' : undefined}>
                      <span>
                        {skill.name}
                        {input.customName && `（${input.customName}）`}
                      </span>
                      <span>
                        {result.final} / {result.half} / {result.fifth}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>裝備</h2>
        {data.weapons.length > 0 ? (
          <table className="print-sheet__table">
            <thead>
              <tr>
                <th>武器</th>
                <th>技能</th>
                <th>一般 / 困難 / 極限</th>
                <th>傷害</th>
                <th>射程</th>
                <th>次數</th>
                <th>裝彈</th>
                <th>故障</th>
              </tr>
            </thead>
            <tbody>
              {data.weapons.map((weapon, index) => {
                const skill = WEAPON_SKILLS.find((item) => item.id === weapon.skillId);
                const result = sheet.skills[weapon.skillId];
                return (
                  <tr key={index}>
                    <td>{value(weapon.name)}</td>
                    <td>{skill?.name ?? '—'}</td>
                    <td>{result ? `${result.final} / ${result.half} / ${result.fifth}` : '—'}</td>
                    <td>{value(weapon.damage)}</td>
                    <td>{value(weapon.range)}</td>
                    <td>{value(weapon.uses)}</td>
                    <td>{value(weapon.ammo)}</td>
                    <td>{value(weapon.malfunction)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <p className="print-sheet__empty">（沒有武器）</p>
        )}
        <TextFields
          hasOtherContent={data.weapons.length > 0}
          fields={[
            ['攜帶物品', data.belongings],
            ['特殊／魔法物品', data.specialItems],
          ]}
        />
      </section>

      <section>
        <h2>背景</h2>
        <TextFields
          fields={[
            ['思想與信念', backstory.beliefs],
            ['重要之人', backstory.significantPeople],
            ['意義非凡之地', backstory.meaningfulLocations],
            ['寶貴之物', backstory.treasuredPossessions],
            ['特點', backstory.traits],
            ['羈絆', backstory.bonds],
            ['背景故事', backstory.story],
            ['故事小劇場／導入', backstory.intro],
          ]}
        />
      </section>

      <section>
        <h2>紀錄</h2>
        {record.relations.length > 0 && (
          <table className="print-sheet__table">
            <thead>
              <tr>
                <th>人際關係：角色</th>
                <th>玩家</th>
                <th>關係</th>
              </tr>
            </thead>
            <tbody>
              {record.relations.map((relation, index) => (
                <tr key={index}>
                  <td>{value(relation.character)}</td>
                  <td>{value(relation.player)}</td>
                  <td>{value(relation.relation)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <TextFields
          hasOtherContent={record.relations.length > 0}
          fields={[
            ['跑過劇本', record.scenariosPlayed],
            ['冒險故事特殊事件', record.specialEvents],
            ['創傷或傷疤', record.scars],
            ['恐懼與狂熱', record.phobias],
            ['第三類接觸', record.encounters],
            ['閱讀的古籍', record.tomes],
            ['已知法術及其使用方法', record.spells],
          ]}
        />
      </section>
    </article>,
    document.body,
  );
}
