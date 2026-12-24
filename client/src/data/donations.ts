import type {
  CreateDonationRequest,
  CreateDonationResponse,
  Donation,
  DonationConfig,
} from '@takoyaki/shared';
import { errorMessage } from './characterApi';
import { dataSource, readData } from './index';
import { mockDonations } from './mock';

// 贊助（docs/spectra/changes/donate-payment/，#186）。
// 付款流程：createDonation 建立訂單 → submitPaymentForm 整頁換到綠界付款頁 →
// 付完綠界導回 /donate/result/:id → getDonation 查狀態。付款成功與否一律以後端為準。

/** 假資料：建立訂單後直接去「付款成功」的結果頁，不會連到綠界 */
const MOCK_CREATED: CreateDonationResponse = {
  id: 'mock-paid',
  action: '/donate/result/mock-paid',
  fields: {},
};

/** 建立贊助訂單。失敗時丟出的錯誤訊息可以直接顯示（例如「金流尚未設定，目前無法付款。」） */
export async function createDonation(amount: number): Promise<CreateDonationResponse> {
  if (dataSource === 'mock') return structuredClone(MOCK_CREATED);

  const body: CreateDonationRequest = { amount };
  const response = await fetch('/api/v1/donations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(await errorMessage(response, '建立贊助失敗，請再試一次。'));
  }
  return (await response.json()) as CreateDonationResponse;
}

/**
 * 把瀏覽器整頁換到綠界付款頁：用 POST 表單送出後端簽好的欄位。
 * 不能用 fetch，因為使用者要在綠界的頁面輸入信用卡。假資料模式直接換到結果頁。
 */
export function submitPaymentForm(created: CreateDonationResponse): void {
  if (dataSource === 'mock') {
    window.location.assign(created.action);
    return;
  }
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = created.action;
  form.hidden = true;
  for (const [name, value] of Object.entries(created.fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}

/** 查自己的一筆贊助；別人的或不存在的回 null（結果頁顯示「找不到這筆贊助。」） */
export async function getDonation(id: string, signal?: AbortSignal): Promise<Donation | null> {
  if (dataSource === 'mock') {
    const found = mockDonations.find((donation) => donation.id === id);
    return found ? structuredClone(found) : null;
  }
  const response = await fetch(`/api/v1/donations/${encodeURIComponent(id)}`, { signal });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(await errorMessage(response, `讀取贊助失敗（HTTP ${response.status}）。`));
  }
  return (await response.json()) as Donation;
}

/** 自己付款成功的贊助紀錄，付款時間新到舊 */
export function listDonations(signal?: AbortSignal): Promise<Donation[]> {
  return readData(
    '/api/v1/donations',
    () =>
      mockDonations
        .filter((donation) => donation.status === 'paid')
        .sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))
        .map((donation) => structuredClone(donation)),
    signal,
  );
}

/** 金流是不是測試環境；假資料模式當作測試環境，方便看到提示 */
export function getDonationConfig(signal?: AbortSignal): Promise<DonationConfig> {
  return readData('/api/v1/donations/config', () => ({ isTestMode: true }), signal);
}
