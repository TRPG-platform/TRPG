import type { DiceRoll } from './DiceTool';
import './DiceHistoryList.css';

// 擲骰工具「擲骰紀錄」分頁：和遊戲房的擲骰紀錄同一個格式，一次擲骰一行、由新到舊，只列結果：
// 「暗骰 · 」＋擲幾次＋算式與結果（例如「2 次 · 3D6 → 6、12」），技能判定加上成功／失敗標籤。

export default function DiceHistoryList({ rolls }: { rolls: readonly DiceRoll[] }) {
  if (rolls.length === 0) {
    return <p className="dice-history__empty">還沒有擲骰紀錄。擲骰後會由新到舊列在這裡。</p>;
  }

  return (
    <ul className="dice-tool__history dice-history" tabIndex={0} aria-label="擲骰紀錄">
      {rolls.map((roll) => (
        <li key={roll.id}>
          {roll.hidden && '暗骰 · '}
          {roll.rounds?.length ?? 1} 次 · {roll.detail}{' '}
          {roll.result && (
            <span
              className={`dice-result dice-result--${roll.result.success ? 'success' : 'failure'}`}
            >
              {roll.result.label}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
