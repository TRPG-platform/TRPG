import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { loginPath, signOut, useSignedIn } from '../auth/session';
import { useMyAccount } from '../data/account';
import UserAvatar from './UserAvatar';
import './TopNav.css';

// 全站頂部導覽列（project-foundation / app-shell「Top navigation bar」，票 #5）。
// 房間以外的每一頁都用這一條；房間內改用精簡頂欄 RoomTopNav（票 #6）。
//
// 連結都用 React Router 的 <Link>，切換頁面不會整頁重新載入。
// 頭像用登入使用者的 avatarUrl（UserAvatar）；「登出」經 auth/session.ts 呼叫 POST /api/v1/auth/logout。

const NAV_ITEMS = [
  { id: 'home', label: '首頁', href: '/' },
  { id: 'scripts', label: '劇本與素材管理', href: '/scripts' },
  { id: 'characters', label: '我的角色', href: '/characters' },
  { id: 'resources', label: '教學與資源', href: '/resources' },
] as const;

type NavSection = (typeof NAV_ITEMS)[number]['id'];

/** 依網址判斷目前在哪個區塊；不屬於任何區塊（例如加入房間頁）時回傳 null。 */
function sectionFromPath(pathname: string): NavSection | null {
  const match = NAV_ITEMS.find((item) =>
    item.href === '/'
      ? pathname === '/'
      : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  return match?.id ?? null;
}

interface TopNavProps {
  /** 目前所在區塊；不傳時依網址判斷。 */
  current?: NavSection | null;
  /**
   * 頁面在子畫面（編輯、詳細資訊、新增表單…）時傳入，返回鍵改成執行它，回到該區塊的總覽。
   * 已經在總覽時不要傳，返回鍵就回到上一頁。
   */
  onBack?: () => void;
  /** 是否顯示中間的頁面切換選項；房間大廳等房間內頁面傳 false 隱藏。預設顯示。 */
  hasNavItems?: boolean;
  /** 標誌是否連回首頁；房間大廳等房間內頁面傳 false，標誌只顯示不能點。預設可以點。 */
  hasLogoLink?: boolean;
}

/** 是否在導覽列區塊的最外層（例如 /scripts、/characters），首頁不算。 */
function isSectionTop(pathname: string) {
  return NAV_ITEMS.some((item) => item.href !== '/' && pathname === item.href);
}

// 返回鍵規則（app-shell spec「Back button」，#89）：
// - 在區塊的子畫面 → 回到該區塊總覽（頁面傳 onBack）
// - 在區塊最外層（劇本與素材管理、我的角色…）→ 回首頁，不管上一動在哪一頁
// - 其他頁面（例如加入房間）→ 回到上一頁
// - 首頁 / 不顯示返回鍵（除非首頁自己傳了 onBack）
export default function TopNav({
  current,
  onBack,
  hasNavItems = true,
  hasLogoLink = true,
}: TopNavProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const section = current === undefined ? sectionFromPath(pathname) : current;
  const signedIn = useSignedIn();
  const showBack = onBack !== undefined || pathname !== '/';

  // React Router 會在 history.state 記下這是站內第幾頁；idx 為 0 代表直接開這個網址
  // （例如貼上連結），沒有站內上一頁，這時改回首頁，免得離開網站。
  const goBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (isSectionTop(pathname)) {
      navigate('/');
      return;
    }
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  return (
    <header className="top-nav">
      <div className="top-nav__start">
        {showBack && (
          <button
            type="button"
            className="top-nav__icon top-nav__back"
            aria-label={onBack ? '返回總覽' : isSectionTop(pathname) ? '返回首頁' : '返回上一頁'}
            onClick={goBack}
          >
            <svg
              viewBox="0 0 24 24"
              width="26"
              height="26"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
              <path d="M20 12H9" />
              <path d="M13 7l-5 5 5 5" />
            </svg>
          </button>
        )}
        {hasLogoLink ? (
          <Link className="top-nav__logo" to="/">
            TAKOYAKI
          </Link>
        ) : (
          <span className="top-nav__logo">TAKOYAKI</span>
        )}
      </div>
      {hasNavItems && (
        <nav className="top-nav__items" aria-label="網站導覽">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.id}
              className="top-nav__item"
              to={item.href}
              aria-current={item.id === section ? 'page' : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      )}
      {/* 未登入：頭像換成登入按鈕（票 #10，團隊決定，規格沒有） */}
      {signedIn ? <SignedInIcons /> : <LoginButton />}
    </header>
  );
}

function LoginButton() {
  const { pathname, search } = useLocation();
  // 首頁登入後回首頁即可；其他頁面登入後回到目前這頁
  const to = loginPath(pathname === '/' ? undefined : pathname + search);
  return (
    <div className="top-nav__icons">
      <Link className="top-nav__login" to={to}>
        登入
      </Link>
    </div>
  );
}

function SignedInIcons() {
  return (
    // 通知鈴鐺拿掉了：通知功能不在這學期範圍（#89）。原本的位置改放贊助按鈕。
    <div className="top-nav__icons">
      <DonateLink />
      <AvatarMenu />
    </div>
  );
}

/** 贊助按鈕（錢幣圖示），開啟贊助頁（app-shell「Donate button」）。 */
function DonateLink() {
  return (
    <Link className="top-nav__icon" to="/donate" aria-label="贊助">
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M14.5 9.5c-.4-.9-1.3-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.2 0-2.1-.6-2.5-1.5" />
        <path d="M12 6.5V8M12 16v1.5" />
      </svg>
    </Link>
  );
}

/** 頭像選單：帳號設定、管理後台（只有管理員，#256）、登出（account-auth「Log out」）。 */
function AvatarMenu() {
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const navigate = useNavigate();
  const isAdmin = useMyAccount()?.isAdmin ?? false;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (
        event instanceof KeyboardEvent
          ? event.key === 'Escape'
          : !ref.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <div className="top-nav__avatar" ref={ref}>
      <button
        type="button"
        className="top-nav__icon"
        aria-label="帳號選單"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <UserAvatar />
      </button>
      {open && (
        <div className="top-nav__menu" role="menu">
          <Link role="menuitem" className="top-nav__menu-item" to="/account">
            帳號設定
          </Link>
          {isAdmin && (
            <Link role="menuitem" className="top-nav__menu-item" to="/admin">
              管理後台
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            className="top-nav__menu-item"
            onClick={() => {
              setLogoutError('');
              void signOut().then(() => {
                setOpen(false);
                navigate('/');
              }).catch(() => setLogoutError('登出失敗，請稍後再試。'));
            }}
          >
            登出
          </button>
          {logoutError && <p role="alert">{logoutError}</p>}
        </div>
      )}
    </div>
  );
}
