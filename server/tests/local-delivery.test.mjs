import test from 'node:test';
import assert from 'node:assert/strict';
import { requireLocalDelivery } from '../src/auth/localDelivery.ts';

test('未接寄信服務時只允許本機測試模式產生驗證資訊', () => {
  assert.doesNotThrow(() => requireLocalDelivery('development'));
  assert.doesNotThrow(() => requireLocalDelivery('test'));
  assert.throws(() => requireLocalDelivery('production'), /尚未設定/);
  assert.throws(() => requireLocalDelivery(undefined), /尚未設定/);
});
