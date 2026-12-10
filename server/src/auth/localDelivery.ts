import { ApiError } from '../errors.js';

/** 寄信尚未整合時，只允許明確啟用的本機開發／測試模式輸出驗證資訊。 */
export function requireLocalDelivery(environment: string | undefined) {
  if (environment !== 'development' && environment !== 'test') {
    throw new ApiError(503, 'delivery-unavailable', '信件寄送服務尚未設定');
  }
}
