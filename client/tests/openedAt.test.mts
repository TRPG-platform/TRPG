import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatOpenedAt } from '../src/features/home/openedAt';

// home-page「Upcoming recruiting games」：卡片顯示開團時間。用本地時間建立日期，測試結果不受時區影響。
test('今年的開團只顯示月日和時間，分鐘補零', () => {
  const now = new Date(2026, 11, 31, 23, 0);
  assert.equal(formatOpenedAt(new Date(2026, 11, 31, 20, 5).toISOString(), now), '12/31 20:05');
  assert.equal(formatOpenedAt(new Date(2026, 0, 3, 9, 30).toISOString(), now), '1/3 09:30');
});

test('跨年後，去年的開團加上年份', () => {
  assert.equal(
    formatOpenedAt(new Date(2026, 11, 31, 20, 5).toISOString(), new Date(2027, 0, 1)),
    '2026/12/31 20:05',
  );
});
