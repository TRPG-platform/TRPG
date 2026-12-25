// 贊助 API（docs/spectra/changes/donate-payment/，#186）
//   POST /api/v1/donations               建立訂單，回傳導去綠界付款頁要送的表單
//   POST /api/v1/donations/ecpay/notify  綠界的付款結果通知（綠界的伺服器打來，不用登入）
//   POST /api/v1/donations/ecpay/return  付完款綠界把瀏覽器導回這裡，再轉到前端的結果頁
//   GET  /api/v1/donations/config        是不是測試金流（贊助頁顯示提示用，不用登入）
//   GET  /api/v1/donations/:id           查自己的一筆訂單（結果頁用）
//   GET  /api/v1/donations               自己付款成功的贊助紀錄
import { randomInt } from 'node:crypto';
import express, { Router, type Request } from 'express';
import {
  DONATION_MAX_AMOUNT,
  DONATION_MIN_AMOUNT,
  type CreateDonationResponse,
  type Donation,
  type DonationConfig,
  type DonationStatus,
} from '@takoyaki/shared';
import type { PrismaClient } from '../generated/prisma/client.js';
import { getCurrentUserId, isUuid } from '../currentUser.js';
import { ApiError, validationError } from '../errors.js';
import { assertEcpayConfig, isEcpayTestMode, readEcpayConfig } from './ecpayConfig.js';
import { createCheckMacValue } from './ecpayCheckMac.js';
import { handleEcpayNotify } from './ecpayNotify.js';

const AMOUNT_RULE_MESSAGE = `金額需為 ${DONATION_MIN_AMOUNT}–${DONATION_MAX_AMOUNT} 的整數`;

const TRADE_NO_PREFIX = 'TK';
const TRADE_NO_RANDOM_LENGTH = 18; // 綠界 MerchantTradeNo 最多 20 字
const ALPHANUMERIC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DEFAULT_APP_URL = 'http://localhost:5173';

/** 前端網址（和寄信用的是同一個 APP_URL），結尾沒有 / */
function appUrl(): string {
  return (process.env.APP_URL?.trim() || DEFAULT_APP_URL).replace(/\/+$/, '');
}

function requireUserId(req: Request): string {
  const userId = getCurrentUserId(req);
  if (!userId) throw new ApiError(401, 'unauthorized', '請先登入');
  return userId;
}

/** API 回傳的一筆贊助：只給前端需要的欄位，不回傳訂單編號和綠界交易編號 */
const donationSelect = {
  id: true,
  amount: true,
  status: true,
  paidAt: true,
  createdAt: true,
} as const;

function toDonation(row: {
  id: string;
  amount: number;
  status: DonationStatus;
  paidAt: Date | null;
  createdAt: Date;
}): Donation {
  return {
    id: row.id,
    amount: row.amount,
    status: row.status,
    paidAt: row.paidAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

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
    Number.isInteger(value) &&
    (value as number) >= DONATION_MIN_AMOUNT &&
    (value as number) <= DONATION_MAX_AMOUNT
  );
}

export function donationRouter(db: PrismaClient): Router {
  assertEcpayConfig();
  const router = Router();

  // 建立訂單：金額由後端檢查，簽好檢查碼後交給前端送出表單，使用者改不了金額
  router.post('/', async (req, res) => {
    const userId = requireUserId(req);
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
      // 導回是使用者自己的瀏覽器，走前端網址（Vite 的 /api 轉給後端）就好，不用經過 ngrok；
      // 免費版 ngrok 對瀏覽器會先顯示警告頁，可能把綠界 POST 過來的資料弄丟
      OrderResultURL: `${appUrl()}/api/v1/donations/ecpay/return`,
      ChoosePayment: 'Credit',
      EncryptType: 1,
    };
    const fields: Record<string, string> = {};
    for (const [key, value] of Object.entries(params)) fields[key] = String(value);
    fields.CheckMacValue = createCheckMacValue(params, config);

    const body: CreateDonationResponse = { id: donation.id, action: config.cashierUrl, fields };
    res.status(201).json(body);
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

  // 付完款綠界用 POST 把瀏覽器導回來，轉成 GET 到前端結果頁（design.md「付款結果頁經後端轉址」）。
  // 這裡不改訂單狀態，結果頁一律以 GET /:id 為準；找不到訂單就回贊助頁
  router.post(
    '/ecpay/return',
    express.urlencoded({ extended: false, limit: '20kb' }),
    async (req, res) => {
      const tradeNo: unknown = req.body?.MerchantTradeNo;
      const donation =
        typeof tradeNo === 'string'
          ? await db.donation.findUnique({ where: { tradeNo }, select: { id: true } })
          : null;
      res.redirect(
        303,
        donation ? `${appUrl()}/donate/result/${donation.id}` : `${appUrl()}/donate`,
      );
    },
  );

  // 自己的贊助紀錄：只列付款成功的，付款時間新到舊（design.md「贊助紀錄只列付款成功的」）
  router.get('/', async (req, res) => {
    const userId = requireUserId(req);
    const rows = await db.donation.findMany({
      where: { userId, status: 'paid' },
      orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
      select: donationSelect,
    });
    res.json(rows.map(toDonation));
  });

  // 是不是測試金流：只回傳布林值，不透露商店代號等設定。要寫在 /:id 前面，不然會被當成訂單 id
  router.get('/config', (_req, res) => {
    const body: DonationConfig = { isTestMode: isEcpayTestMode() };
    res.json(body);
  });

  // 查一筆訂單：別人的或不存在的一律 404，不透露訂單存不存在
  router.get('/:id', async (req, res) => {
    const userId = requireUserId(req);
    const { id } = req.params;
    const row = isUuid(id)
      ? await db.donation.findFirst({ where: { id, userId }, select: donationSelect })
      : null;
    if (!row) throw new ApiError(404, 'not-found', '找不到這筆贊助。');
    res.json(toDonation(row));
  });

  return router;
}
