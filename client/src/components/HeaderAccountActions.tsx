import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { signOut } from '../auth/session';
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

/** 頭像選單：帳號設定、登出（account-auth「Log out」）。 */
function AvatarMenu() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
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
          <button
            type="button"
            role="menuitem"
            className="top-nav__menu-item"
            onClick={() => {
              // 和全站導覽列 TopNav 的登出相同：切成未登入再回首頁（#10）。
              // TODO(account-auth)：先呼叫 POST /api/auth/logout。
              setOpen(false);
              signOut();
              navigate('/');
            }}
          >
            登出
          </button>
        </div>
      )}
    </div>
  );
}
