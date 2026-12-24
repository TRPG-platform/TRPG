import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { signOut } from '../auth/session';
import { useMyAccount } from '../data/account';
import UserAvatar from './UserAvatar';
import './TopNav.css';

export default function HeaderAccountActions() {
  return (
    // 通知鈴鐺拿掉了：通知功能不在這學期範圍（#89）。
    <div className="top-nav__icons">
      <AvatarMenu />
    </div>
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
