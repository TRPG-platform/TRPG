// 綠界設定（donate-payment design.md「設定與環境切換」）。
// 一律在用到時才讀 process.env：index.ts 的 import 比載入 .env 早執行，模組最上層讀會拿到空值。

/** 綠界公開的測試商店代號，正式環境不能用 */
export const ECPAY_TEST_MERCHANT_ID = '3002607';

const CASHIER_URLS = {
  stage: 'https://payment-stage.ecpay.com.tw/Cashier/AioCheckOut/V5',
  production: 'https://payment.ecpay.com.tw/Cashier/AioCheckOut/V5',
} as const;

export type EcpayEnv = keyof typeof CASHIER_URLS;

export interface EcpayConfig {
  env: EcpayEnv;
  merchantId: string;
  hashKey: string;
  hashIv: string;
  /** 付款頁網址：表單送到這裡 */
  cashierUrl: string;
  /** 綠界連得到的後端網址，結尾沒有 / */
  publicApiUrl: string;
}

function readEnv(): EcpayEnv {
  const value = process.env.ECPAY_ENV || 'stage';
  if (value !== 'stage' && value !== 'production') {
    throw new Error(`ECPAY_ENV 只能是 stage 或 production，目前是「${value}」`);
  }
  return value;
}

/**
 * 啟動時檢查：設定值寫錯、或正式環境用了測試商店時直接報錯，不要等到有人付款才發現。
 * 沒填綠界設定不算錯（贊助 API 會回 503，其他功能照常）。
 */
export function assertEcpayConfig(): void {
  const env = readEnv();
  if (env === 'production' && process.env.ECPAY_MERCHANT_ID === ECPAY_TEST_MERCHANT_ID) {
    throw new Error('ECPAY_ENV=production 不能用綠界的測試商店代號 3002607');
  }
}

/** 讀綠界設定；有任何一項沒填就回 null，由呼叫端回 503。 */
export function readEcpayConfig(): EcpayConfig | null {
  const merchantId = process.env.ECPAY_MERCHANT_ID;
  const hashKey = process.env.ECPAY_HASH_KEY;
  const hashIv = process.env.ECPAY_HASH_IV;
  const publicApiUrl = process.env.PUBLIC_API_URL?.replace(/\/+$/, '');
  if (!merchantId || !hashKey || !hashIv || !publicApiUrl) return null;
  const env = readEnv();
  return { env, merchantId, hashKey, hashIv, cashierUrl: CASHIER_URLS[env], publicApiUrl };
}

/** 綠界設定齊全且用測試環境時是 true（贊助頁顯示「不會實際扣款」）；沒設定或正式環境是 false */
export function isEcpayTestMode(): boolean {
  return readEcpayConfig()?.env === 'stage';
}
