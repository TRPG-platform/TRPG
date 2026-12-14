// 贊助 API（docs/spectra/changes/donate-payment/，#186）
//   POST /api/v1/donations               建立訂單，回傳導去綠界付款頁要送的表單
//   POST /api/v1/donations/ecpay/notify  綠界的付款結果通知（綠界的伺服器打來，不用登入）
import { randomInt } from 'node:crypto';
import express, { Router } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import { getCurrentUserId } from '../currentUser.js';
import { ApiError, validationError } from '../errors.js';
import { assertEcpayConfig, readEcpayConfig } from './ecpayConfig.js';
import { createCheckMacValue } from './ecpayCheckMac.js';
import { handleEcpayNotify } from './ecpayNotify.js';

export const MIN_AMOUNT = 10;
export const MAX_AMOUNT = 999;
const AMOUNT_RULE_MESSAGE = `金額需為 ${MIN_AMOUNT}–${MAX_AMOUNT} 的整數`;

const TRADE_NO_PREFIX = 'TK';
const TRADE_NO_RANDOM_LENGTH = 18; // 綠界 MerchantTradeNo 最多 20 字
const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 送給綠界的訂單編號：TK 加 18 個隨機英數字（design.md「訂單編號另開欄位」） */
function createTradeNo(): string {
  let random = '';
  for (let i = 0; i < TRADE_NO_RANDOM_LENGTH; i += 1) {
    random += ALPHANUMERIC[randomInt(ALPHANUMERIC.length)];
  }
  return TRADE_NO_PREFIX + random;
}

/** 綠界的 MerchantTradeDate：台灣時間 yyyy/MM/dd HH:mm:ss */
function formatTradeDate(date: Date): string {
  const [day, time] = new Date(date.getTime() + TAIPEI_OFFSET_MS).toISOString().split('T');
  return `${day.replaceAll('-', '/')} ${time.slice(0, 8)}`;
}

function isValidAmount(value: unknown): value is number {
  return (
    Number.isInteger(value) && (value as number) >= MIN_AMOUNT && (value as number) <= MAX_AMOUNT
  );
}

export function donationRouter(db: PrismaClient): Router {
  assertEcpayConfig();
  const router = Router();

  // 建立訂單：金額由後端檢查，簽好檢查碼後交給前端送出表單，使用者改不了金額
  router.post('/', async (req, res) => {
    const userId = getCurrentUserId(req);
    if (!userId) throw new ApiError(401, 'unauthorized', '請先登入');
    const amount: unknown = req.body?.amount;
    if (!isValidAmount(amount)) throw validationError({ amount: AMOUNT_RULE_MESSAGE });
    const config = readEcpayConfig();
    if (!config) throw new ApiError(503, 'payment-not-configured', '金流尚未設定，目前無法付款。');

    const donation = await db.donation.create({
      data: { userId, amount, tradeNo: createTradeNo() },
      select: { id: true, tradeNo: true, createdAt: true },
    });
    const params: Record<string, string | number> = {
      MerchantID: config.merchantId,
      MerchantTradeNo: donation.tradeNo,
      MerchantTradeDate: formatTradeDate(donation.createdAt),
      PaymentType: 'aio',
      TotalAmount: amount,
      TradeDesc: 'Takoyaki 贊助',
      ItemName: `Takoyaki 贊助 NT$ ${amount}`,
      ReturnURL: `${config.publicApiUrl}/api/v1/donations/ecpay/notify`,
      OrderResultURL: `${config.publicApiUrl}/api/v1/donations/ecpay/return`,
      ChoosePayment: 'Credit',
      EncryptType: 1,
    };
    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(params)) fields[key] = String(value);
    fields.CheckMacValue = createCheckMacValue(params, config);

    res.status(201).json({ id: donation.id, action: config.cashierUrl, fields });
  });

  // 綠界的付款通知：表單格式（urlencoded），回應一定要是純文字。
  // 檢查碼正確就回 1|OK（就算沒改訂單），不然綠界會一直重送；錯誤回 400，訂單不動
  router.post(
    '/ecpay/notify',
    express.urlencoded({ extended: false, limit: '20kb' }),
    async (req, res) => {
      const config = readEcpayConfig();
      if (!config) {
        res.status(503).type('text/plain').send('0|Not configured');
        return;
      }
      const outcome = await handleEcpayNotify(db, config, req.body ?? {});
      if (outcome.result === 'invalid') {
        console.warn('[donations] 綠界通知的檢查碼錯誤，已忽略');
        res.status(400).type('text/plain').send('0|CheckMacValue error');
        return;
      }
      if (outcome.result === 'ignored') {
        console.warn(
          `[donations] 綠界通知未處理（${outcome.reason}）：${String(req.body.MerchantTradeNo)}`,
        );
      }
      res.type('text/plain').send('1|OK');
    },
  );

  return router;
}
