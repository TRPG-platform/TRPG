import { useMyAccount } from '../data/account';

interface UserAvatarProps {
  /** 直徑（px），預設 28，和導覽列設計稿相同。 */
  size?: number;
}

/**
 * 目前使用者的頭像（導覽列、房間頂欄、帳號設定頁共用，#105）。
 * 有上傳頭像就顯示圖片，沒有就顯示預設的人形圖示。純裝飾，旁邊的按鈕或文字負責說明。
 */
export default function UserAvatar({ size = 28 }: UserAvatarProps) {
  const account = useMyAccount();

  if (account?.avatarUrl) {
    return (
      <img
        className="user-avatar"
        src={account.avatarUrl}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 28 28"
      width={size}
      height={size}
      aria-hidden="true"
      className="top-nav__avatar-svg"
    >
      <circle cx="14" cy="14" r="14" className="top-nav__avatar-bg" />
      <circle cx="14" cy="11" r="4.6" className="top-nav__avatar-fg" />
      <path d="M5.6 22.6c1.9-3.6 5-5.3 8.4-5.3s6.5 1.7 8.4 5.3" className="top-nav__avatar-fg" />
    </svg>
  );
}
