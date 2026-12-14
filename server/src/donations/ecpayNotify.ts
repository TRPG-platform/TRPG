// 處理綠界的付款結果通知（ReturnURL）。
// design.md「只相信伺服器之間的通知，同一筆只處理一次」；規格 donation-payment「Record the payment result from ECPay」。
import type { PrismaClient } from '../generated/prisma/client.js';
import type { EcpayConfig } from './ecpayConfig.js';
import { verifyCheckMacValue } from './ecpayCheckMac.js';

/**
 * 處理結果：
 * - invalid：檢查碼錯誤，回 400，訂單不動
 * - paid／failed：訂單改了狀態
 * - ignored：檢查碼正確但不處理（找不到訂單、金額或商店不符、正式環境的模擬付款、已經處理過），
 *   一樣回 1|OK，不然綠界會一直重送
 */
export type NotifyOutcome =
  { result: 'invalid' } | { result: 'paid' | 'failed' } | { result: 'ignored'; reason: string };

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 綠界的 PaymentDate 是台灣時間 yyyy/MM/dd HH:mm:ss；格式不對時用現在時間 */
function parsePaymentDate(value: string | undefined): Date {
  const match = value?.match(/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2}):(\d{2})$/);
  if (!match) return new Date();
  const [, y, mo, d, h, mi, s] = match.map(Number);
  const time = Date.UTC(y, mo - 1, d, h, mi, s) - TAIPEI_OFFSET_MS;
  return Number.isNaN(time) ? new Date() : new Date(time);
}

export async function handleEcpayNotify(
  db: PrismaClient,
  config: EcpayConfig,
  body: Record<string, unknown>,
): Promise<NotifyOutcome> {
  // urlencoded 解析後，同名參數重複出現會變成陣列；綠界不會這樣送，當成偽造
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(body)) {
    if (typeof value !== 'string') return { result: 'invalid' };
    params[key] = value;
  }
  if (!verifyCheckMacValue(params, config)) return { result: 'invalid' };

  if (params.MerchantID !== config.merchantId) return { result: 'ignored', reason: '商店代號不符' };
  const donation = await db.donation.findUnique({
    where: { tradeNo: params.MerchantTradeNo ?? '' },
    select: { id: true, amount: true },
  });
  if (!donation) return { result: 'ignored', reason: '找不到訂單' };
  if (params.TradeAmt !== String(donation.amount)) return { result: 'ignored', reason: '金額不符' };
  if (params.SimulatePaid === '1' && config.env === 'production') {
    return { result: 'ignored', reason: '正式環境的模擬付款' };
  }

  if (params.RtnCode === '1') {
    // 付款成功：pending 或 failed 都可以改成 paid（通知可能晚到、順序顛倒），已經 paid 的不動
    const { count } = await db.donation.updateMany({
      where: { id: donation.id, status: { in: ['pending', 'failed'] } },
      data: {
        status: 'paid',
        paidAt: parsePaymentDate(params.PaymentDate),
        providerTradeNo: params.TradeNo || null,
      },
    });
    return count ? { result: 'paid' } : { result: 'ignored', reason: '已經處理過' };
  }

  // 付款失敗：只改還在 pending 的，不會把已經成功的蓋掉
  const { count } = await db.donation.updateMany({
    where: { id: donation.id, status: 'pending' },
    data: { status: 'failed', providerTradeNo: params.TradeNo || null },
  });
  return count ? { result: 'failed' } : { result: 'ignored', reason: '已經處理過' };
}
