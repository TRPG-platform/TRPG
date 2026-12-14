// 綠界 CheckMacValue（檢查碼）的產生與驗證。
// 規則見綠界文件「檢查碼機制說明」https://developers.ecpay.com.tw/?p=2902
// 與 donate-payment design.md「自己用 crypto 算 CheckMacValue，不裝 SDK」。
import { createHash, timingSafeEqual } from 'node:crypto';

export type EcpayParams = Record<string, string | number>;

export interface EcpayKeys {
  hashKey: string;
  hashIv: string;
}

/**
 * 照綠界的 .NET URL encode 規則編碼（URLEncode 轉換表 https://developers.ecpay.com.tw/?p=2904）：
 * 空白變 +，- _ . ! * ( ) 不編碼，~ 和 ' 要編碼。
 * encodeURIComponent 本來就不編 - _ . ! * ( )，但也不編 ~ 和 '，所以另外補上。
 */
function ecpayUrlEncode(value: string): string {
  return encodeURIComponent(value).replace(/%20/g, '+').replace(/~/g, '%7e').replace(/'/g, '%27');
}

/** 依參數名稱不分大小寫排序；名稱相同時（理論上不會）再比原字串，讓結果固定。 */
function compareKeys(a: string, b: string): number {
  const lowerA = a.toLowerCase();
  const lowerB = b.toLowerCase();
  if (lowerA !== lowerB) return lowerA < lowerB ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 算出 CheckMacValue。params 裡如果已經有 CheckMacValue，會被排除不算。 */
export function createCheckMacValue(params: EcpayParams, keys: EcpayKeys): string {
  const query = Object.keys(params)
    .filter((key) => key !== 'CheckMacValue')
    .sort(compareKeys)
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  const raw = `HashKey=${keys.hashKey}&${query}&HashIV=${keys.hashIv}`;
  const encoded = ecpayUrlEncode(raw).toLowerCase();
  return createHash('sha256').update(encoded).digest('hex').toUpperCase();
}

/** 驗證綠界送來的參數：重算 CheckMacValue 並用固定時間比對，避免從回應時間猜出正確值。 */
export function verifyCheckMacValue(params: EcpayParams, keys: EcpayKeys): boolean {
  const received = params.CheckMacValue;
  if (typeof received !== 'string') return false;
  const expected = Buffer.from(createCheckMacValue(params, keys));
  const actual = Buffer.from(received.toUpperCase());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
