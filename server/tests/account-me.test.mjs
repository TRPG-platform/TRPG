// 帳號設定 API 的小工具（server/src/auth/rules.ts），不用資料庫
import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import {
  describeDevice,
  detectAvatarType,
  isValidPassword,
  normalizeDisplayName,
} from '../src/auth/rules.ts';

test('User-Agent 轉成「瀏覽器 · 系統」', () => {
  const chromeWin =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const edgeWin = `${chromeWin} Edg/131.0.0.0`;
  const safariIphone =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const chromeMac =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const firefoxAndroid = 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0';
  assert.equal(describeDevice(chromeWin), 'Chrome · Windows');
  assert.equal(describeDevice(edgeWin), 'Edge · Windows');
  assert.equal(describeDevice(safariIphone), 'Safari · iPhone');
  assert.equal(describeDevice(chromeMac), 'Chrome · macOS');
  assert.equal(describeDevice(firefoxAndroid), 'Firefox · Android');
  assert.equal(describeDevice('curl/8.4.0'), '未知的裝置');
  assert.equal(describeDevice(null), '未知的裝置');
});

test('新密碼規則：至少 6 個字、要有英文和數字、不超過 72 位元組', () => {
  assert.equal(isValidPassword('abc123'), true);
  assert.equal(isValidPassword('abc12'), false);
  assert.equal(isValidPassword('abcdef'), false);
  assert.equal(isValidPassword('123456'), false);
  assert.equal(isValidPassword(`a1${'x'.repeat(70)}`), true);
  assert.equal(isValidPassword(`a1${'x'.repeat(71)}`), false);
  assert.equal(isValidPassword(123456), false);
});

test('暱稱去頭尾空白後 1–20 個字，emoji 算 1 個字', () => {
  assert.equal(normalizeDisplayName('  翎  '), '翎');
  assert.equal(normalizeDisplayName('🐙'.repeat(20)), '🐙'.repeat(20));
  assert.equal(normalizeDisplayName('🐙'.repeat(21)), null);
  assert.equal(normalizeDisplayName('   '), null);
  assert.equal(normalizeDisplayName(undefined), null);
});

test('頭像只認檔頭是 JPG、PNG、WebP 的檔案', () => {
  assert.equal(detectAvatarType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'jpg');
  assert.equal(
    detectAvatarType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])),
    'png',
  );
  assert.equal(detectAvatarType(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1')), 'webp');
  assert.equal(detectAvatarType(Buffer.from('GIF89a')), null);
  assert.equal(detectAvatarType(Buffer.from('<svg></svg>')), null);
});
