// 贊助頁的測試金流提示：只有綠界設定齊全且 ECPAY_ENV=stage 時才算測試金流。不用資料庫
/* global process */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isEcpayTestMode } from '../dist/donations/ecpayConfig.js';

const KEYS = [
  'ECPAY_ENV',
  'ECPAY_MERCHANT_ID',
  'ECPAY_HASH_KEY',
  'ECPAY_HASH_IV',
  'PUBLIC_API_URL',
];

const FULL_CONFIG = {
  ECPAY_MERCHANT_ID: '3002607',
  ECPAY_HASH_KEY: 'pwFHCqoQZGmho4w6',
  ECPAY_HASH_IV: 'EkRm7iFT261dpevs',
  PUBLIC_API_URL: 'https://example.com',
};

/** 用指定的環境變數呼叫 isEcpayTestMode，呼叫完還原 */
function testModeWith(env) {
  const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
  for (const key of KEYS) delete process.env[key];
  Object.assign(process.env, env);
  try {
    return isEcpayTestMode();
  } finally {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

test('ECPAY_ENV=stage 且設定齊全：是測試金流', () => {
  assert.equal(testModeWith({ ...FULL_CONFIG, ECPAY_ENV: 'stage' }), true);
});

test('沒填 ECPAY_ENV 時預設 stage：是測試金流', () => {
  assert.equal(testModeWith(FULL_CONFIG), true);
});

test('ECPAY_ENV=production：不是測試金流，不顯示「不會實際扣款」', () => {
  assert.equal(
    testModeWith({ ...FULL_CONFIG, ECPAY_ENV: 'production', ECPAY_MERCHANT_ID: '1234567' }),
    false,
  );
});

test('綠界沒設定齊全（不能付款）：不顯示提示', () => {
  assert.equal(testModeWith({ ECPAY_ENV: 'stage' }), false);
  const withoutUrl = { ...FULL_CONFIG };
  delete withoutUrl.PUBLIC_API_URL;
  assert.equal(testModeWith({ ...withoutUrl, ECPAY_ENV: 'stage' }), false);
});
