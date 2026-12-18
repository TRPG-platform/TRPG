/* global process, fetch */
// 管理後台（#256）不用資料庫的部分：輸入檢查、最後活動、30 天篩選邊界、requireAdmin
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {
  isInactive,
  latestActivity,
  readInactive,
  readPage,
  readReason,
} from '../src/admin/rules.ts';
import { requireAdmin } from '../src/admin/requireAdmin.ts';
import { errorHandler } from '../src/errors.ts';

const day = (value) => new Date(`${value}T12:00:00+08:00`);

test('原因：去掉前後空白後 1–200 字，不合回 400 並寫在 fields.reason', () => {
  assert.equal(readReason({ reason: '  洗版  ' }), '洗版');
  assert.equal(readReason({ reason: '🐙'.repeat(200) }), '🐙'.repeat(200));
  for (const body of [{ reason: '   ' }, { reason: 'a'.repeat(201) }, {}, undefined, { reason: 12 }]) {
    assert.throws(
      () => readReason(body),
      (error) => error.status === 400 && typeof error.fields?.reason === 'string',
    );
  }
});

test('page 和 inactive 格式不對回 400', () => {
  assert.equal(readPage(undefined), 1);
  assert.equal(readPage('3'), 3);
  for (const value of ['0', '-1', '1.5', 'abc', '']) {
    assert.throws(() => readPage(value), (error) => error.status === 400);
  }
  assert.equal(readInactive(undefined), false);
  assert.equal(readInactive('30'), true);
  assert.throws(() => readInactive('7'), (error) => error.status === 400);
});

test('房間最後活動：spec 的範例（2026-12-31 勾選超過 30 天）', () => {
  const now = day('2026-12-31');
  const rooms = {
    A: latestActivity(day('2026-10-01'), day('2026-11-20'), null),
    B: latestActivity(day('2026-10-01'), day('2026-12-05'), day('2026-12-10')),
    C: latestActivity(day('2026-11-25'), undefined, undefined),
    D: latestActivity(day('2026-12-02')),
  };
  assert.deepEqual(rooms.A, day('2026-11-20'));
  assert.deepEqual(rooms.B, day('2026-12-10'));
  assert.deepEqual(
    Object.entries(rooms).filter(([, at]) => isInactive(at, now)).map(([name]) => name),
    ['A', 'C'],
  );
});

test('30 天篩選的邊界：剛好 30 天不算，多 1 毫秒才算', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;
  assert.equal(isInactive(new Date(now.getTime() - thirtyDays), now), false);
  assert.equal(isInactive(new Date(now.getTime() - thirtyDays - 1), now), true);
});

async function callAdmin(role, userId) {
  process.env.ROOM_DEV_AUTH = 'true';
  const db = { user: { findFirst: async () => (role ? { role } : null) } };
  const app = express();
  app.get('/admin', requireAdmin(db), (_req, res) => res.json({ ok: true }));
  app.use(errorHandler);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/admin`, {
      headers: userId ? { 'x-dev-user-id': userId } : {},
    });
    return response.status;
  } finally {
    delete process.env.ROOM_DEV_AUTH;
    await new Promise((resolve) => server.close(resolve));
  }
}

test('requireAdmin：未登入 401、一般使用者 403、管理員通過', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  assert.equal(await callAdmin('admin', undefined), 401);
  assert.equal(await callAdmin('user', id), 403);
  assert.equal(await callAdmin(null, id), 403); // 已刪除或已停權：查不到
  assert.equal(await callAdmin('admin', id), 200);
});
