import { useEffect, useRef, useState } from 'react';
import { revokeScriptShare } from '../../data/scriptTransfer';
import '../../components/ConfirmDialog.css';
import './script-transfer.css';

type Share = { token: string; titles: string[] };
export default function ScriptShareDialog({ share, onClose }: { share: Share; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState('');
  const [isRevoking, setIsRevoking] = useState(false);
  const [isRevoked, setIsRevoked] = useState(false);
  const url = new URL(`/scripts/shared/${share.token}`, window.location.origin).href;
  useEffect(() => {
    close.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isRevoking) { event.stopPropagation(); onClose(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isRevoking, onClose]);
  return <div className="confirm-dialog__backdrop">
    <section className="confirm-dialog script-share" role="dialog" aria-modal="true" aria-labelledby="script-share-title" onKeyDown={event => {
      if (event.key !== 'Tab') return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'));
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
      <h2 id="script-share-title" className="confirm-dialog__title">分享劇本連結</h2>
      <p>取得連結並登入後，可將這 {share.titles.length} 份劇本與圖片複製為自己的新草稿。</p>
      <ul>{share.titles.map((title, i) => <li key={i}>{title}</li>)}</ul>
      {!isRevoked && <><label htmlFor="script-share-link">分享連結</label><input id="script-share-link" ref={field} readOnly value={url} onFocus={event => event.target.select()} /></>}
      {['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) && <p>目前是本機網址，只有這台電腦能使用。要分享給其他人，需使用可連線的測試網站。</p>}
      {message && <p role="status">{message}</p>}
      <div className="confirm-dialog__actions">
        {!isRevoked && <>
          <button className="confirm-dialog__button" type="button" disabled={isRevoking} onClick={async () => {
            setIsRevoking(true);
            try { await revokeScriptShare(share.token); setIsRevoked(true); setMessage('連結已撤銷；已複製到他人劇本庫的內容會保留。'); }
            catch (error) { setMessage(error instanceof Error ? error.message : '撤銷失敗。'); }
            finally { setIsRevoking(false); }
          }}>撤銷連結</button>
          <button className="confirm-dialog__button confirm-dialog__button--primary" type="button" disabled={isRevoking} onClick={async () => {
            try { await navigator.clipboard.writeText(url); setMessage('已複製分享連結。'); }
            catch { field.current?.focus(); field.current?.select(); setMessage('請按 Ctrl+C 複製已選取的連結。'); }
          }}>複製連結</button>
        </>}
        <button ref={close} className="confirm-dialog__button" type="button" disabled={isRevoking} onClick={onClose}>完成</button>
      </div>
    </section>
  </div>;
}
