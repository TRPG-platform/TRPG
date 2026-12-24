import test from 'node:test';
import assert from 'node:assert/strict';
import { connectionOptions } from '../dist/db.js';

// backend-shared-spec 二.6：資料庫連線一律用 UTC，非 public 的 schema 另外設 search_path
test('資料庫連線設定：一律用 UTC，非 public 的 schema 加上 search_path', () => {
  assert.equal(connectionOptions(), '-c TimeZone=UTC');
  assert.equal(connectionOptions('public'), '-c TimeZone=UTC');
  assert.equal(connectionOptions('team_test'), '-c TimeZone=UTC -c search_path=team_test');
});
