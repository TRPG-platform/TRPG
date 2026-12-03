import { useMyAccount } from '../data/account';

/**
 * 頭像選單最上面的使用者名稱（#105）：改名後這裡跟著更新。
 * 只是標示目前登入的是誰，不是選單項目。
 */
export default function AccountName() {
  const account = useMyAccount();
  if (!account) return null;
  return <p className="top-nav__menu-name">{account.displayName}</p>;
}
