import type { SessionLog, SessionLogEntry, SessionLogMember, SessionLogRollResult } from '@takoyaki/shared';

// 團錄的 HTML 檔（session-log-export「Session log file」，#226）
// - 只有一個檔案，不載入任何外部的圖片、字型或程式，離線也能打開。
// - 使用者輸入的文字一律經過 escapeHtml 才放進去；另外用 CSP 擋掉所有程式。
// - 顏色用瀏覽器的系統顏色，跟著使用者的深淺色設定。

const CHANNEL_LABELS = { main: '', clue: '線索', ooc: '場外', whisper: '私訊' } as const;
const DIFFICULTY_LABELS = { normal: '普通', hard: '困難', extreme: '極限' } as const;

const STYLE = `
:root { color-scheme: light dark; }
body { max-width: 48rem; margin: 0 auto; padding: 1.5rem 1rem; background: Canvas; color: CanvasText; font-family: system-ui, sans-serif; line-height: 1.6; overflow-wrap: anywhere; }
h1 { margin: 0 0 .5rem; font-size: 1.6rem; }
h2 { margin: 2rem 0 .5rem; border-bottom: 1px solid GrayText; font-size: 1.2rem; }
h3 { margin: 1.5rem 0 .5rem; font-size: 1rem; }
p { margin: 0; }
table { width: 100%; border-collapse: collapse; }
caption { color: GrayText; font-size: .875rem; text-align: start; }
th, td { border-bottom: 1px solid GrayText; padding: .3rem .5rem .3rem 0; text-align: start; vertical-align: top; }
ol { margin: 0; padding: 0; list-style: none; }
li { display: grid; grid-template-columns: 3.5rem minmax(0, 1fr); padding: .35rem 0; break-inside: avoid; }
time, .meta, small { color: GrayText; font-size: .875rem; }
.tag { border: 1px solid GrayText; border-radius: .25rem; padding: 0 .3rem; font-size: .75rem; }
.text { white-space: pre-wrap; }
`;

function escapeHtml(text: string | number): string {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** 時間換成使用者時區的日期（2026-12-16）和時分（20:01）；timeZone 沒給就用瀏覽器的時區 */
function localTime(iso: string, timeZone?: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

const tag = (label: string) => `<span class="tag">${label}</span> `;

function memberRow(member: SessionLogMember): string {
  const stat = (value: SessionLogMember['hp']) => (value ? `${value.current}/${value.max}` : '—');
  const cells = [
    member.role === 'gm' ? 'GM' : 'PL', member.displayName, member.characterName ?? '—', member.occupation || '—',
    stat(member.hp), stat(member.san),
  ];
  return `<tr>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`;
}

/** 例如「偵查 ≤ 65（困難難度）→ 34 困難成功」「2d6+2 → 10（3、5）」 */
function rollText(roll: SessionLogRollResult): string {
  const difficulty = roll.difficulty ? `（${DIFFICULTY_LABELS[roll.difficulty]}難度）` : '';
  const command = roll.target === null
    ? roll.expression
    : `${roll.skillName ?? roll.expression} ≤ ${roll.target}${difficulty}`;
  const bonus = roll.bonusDice === 0 ? ''
    : `${roll.bonusDice > 0 ? '獎勵骰' : '懲罰骰'} ${Math.abs(roll.bonusDice)} 顆：`;
  // 只有一顆、沒有加減時，點數就是總和，不用重複寫
  const isPlain = roll.diceValues.length === 1 && roll.diceValues[0] === roll.total;
  const dice = isPlain ? '' : `（${bonus}${roll.diceValues.join('、')}）`;
  return `${command} → ${roll.total}${dice}${roll.resultLabel ? ` ${roll.resultLabel}` : ''}`;
}

function entryBody(entry: SessionLogEntry): string {
  if (entry.kind === 'roll') {
    const name = `<strong>${escapeHtml(entry.rollerName)}</strong>`;
    if (!entry.result) return `<p>${name} 進行了一次暗骰</p>`;
    return `<p>${tag(entry.isHidden ? '暗骰' : '擲骰')}${name}</p><p class="text">${escapeHtml(rollText(entry.result))}</p>`;
  }
  const channel = CHANNEL_LABELS[entry.channel];
  const recipient = entry.recipientName === null ? '' : ` → ${escapeHtml(entry.recipientName)}`;
  const head = `${channel && tag(channel)}${entry.isNpc ? tag('NPC') : ''}<strong>${escapeHtml(entry.speakerName)}${recipient}</strong>`;
  const image = entry.hasImage ? '<p class="meta">［圖片］</p>' : '';
  const edited = entry.isEdited ? '<small>（已編輯）</small>' : '';
  const body = entry.body || edited ? `<p class="text">${escapeHtml(entry.body)}${edited}</p>` : '';
  return `<p>${head}</p>${body}${image}`;
}

/** 時間軸：換日時加上日期標題 */
function timeline(entries: SessionLogEntry[], timeZone?: string): string {
  if (entries.length === 0) return '<p>還沒有任何紀錄。</p>';
  const days: { date: string; items: string[] }[] = [];
  for (const entry of entries) {
    const { date, time } = localTime(entry.createdAt, timeZone);
    if (days.at(-1)?.date !== date) days.push({ date, items: [] });
    days.at(-1)?.items.push(`<li><time>${time}</time><div>${entryBody(entry)}</div></li>`);
  }
  return days.map(({ date, items }) => `<h3>${date}</h3>\n<ol>\n${items.join('\n')}\n</ol>`).join('\n');
}

export function buildSessionLogHtml(log: SessionLog, timeZone?: string): string {
  const title = escapeHtml(log.scriptTitle ?? `房間 ${log.roomCode}`);
  const exported = localTime(log.exportedAt, timeZone);
  const note = log.note === null ? ''
    : `<h2>我的備忘錄</h2>\n<p class="text">${log.note ? escapeHtml(log.note) : '（沒有內容）'}</p>`;
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>團錄：${title}</title>
<style>${STYLE}</style>
</head>
<body>
<h1>${title}</h1>
<p class="meta">房號 ${escapeHtml(log.roomCode)}｜規則 ${escapeHtml(log.ruleSystem)}｜匯出時間 ${exported.date} ${exported.time}</p>
<h2>成員</h2>
<table>
<caption>HP、SAN 是匯出時的數值</caption>
<thead><tr><th>身分</th><th>玩家</th><th>角色</th><th>職業</th><th>HP</th><th>SAN</th></tr></thead>
<tbody>
${log.members.map(memberRow).join('\n')}
</tbody>
</table>
<h2>紀錄</h2>
${timeline(log.entries, timeZone)}
${note}
</body>
</html>
`;
}

/** 團錄_<劇本名稱>_<日期>.html；檔名不能用的字元換成 _，讀不到劇本名稱時用房號 */
export function sessionLogFileName(log: SessionLog, timeZone?: string): string {
  const title = (log.scriptTitle ?? log.roomCode).replace(/[\\/:*?"<>|\p{Cc}]/gu, '_');
  return `團錄_${title}_${localTime(log.exportedAt, timeZone).date}.html`;
}

export function downloadSessionLog(log: SessionLog): void {
  const url = URL.createObjectURL(new Blob([buildSessionLogHtml(log)], { type: 'text/html;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = sessionLogFileName(log);
  document.body.append(link);
  link.click();
  link.remove();
  // 等瀏覽器開始下載後再釋放
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
