// 贊助（docs/spectra/changes/donate-payment/，#186）

/** 自訂金額的範圍（新台幣整數）；前端提示和後端檢查共用 */
export const DONATION_MIN_AMOUNT = 10;
export const DONATION_MAX_AMOUNT = 999;

/** pending：還沒收到綠界的通知；paid：付款成功；failed：付款失敗 */
export type DonationStatus = 'pending' | 'paid' | 'failed';

/** `GET /api/v1/donations/:id` 的回傳，也是 `GET /api/v1/donations` 的一筆 */
export interface Donation {
  id: string;
  /** 新台幣 */
  amount: number;
  status: DonationStatus;
  /** 付款成功時間（ISO 8601）；還沒付款成功時是 null */
  paidAt: string | null;
  /** 建立訂單時間（ISO 8601） */
  createdAt: string;
}

/** `POST /api/v1/donations` 的 body */
export interface CreateDonationRequest {
  amount: number;
}

/** `POST /api/v1/donations` 的回傳：前端用 POST 把 fields 送到 action（綠界付款頁） */
export interface CreateDonationResponse {
  id: string;
  action: string;
  fields: Record<string, string>;
}

/** `GET /api/v1/donations/config` 的回傳：贊助頁用來決定要不要顯示提示 */
export interface DonationConfig {
  /** 綠界用測試環境（ECPAY_ENV=stage），付款不會真的扣款 */
  isTestMode: boolean;
}
