import { useEffect, useRef, useState } from 'react';
import { importScriptShare, parseScriptShareLink } from '../../data/scriptTransfer';
import '../../components/ConfirmDialog.css';
import './script-transfer.css';

export default function ScriptImportLinkDialog({ onImported, onClose }: { onImported: (count: number) => Promise<void>; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { field.current?.focus(); }, []);
  async function submit(link: string) {
    if (pending.current) return;
    setError('');
    let token: string;
    try { token = parseScriptShareLink(link, window.location.origin); }
    catch (reason) { setError((reason as Error).message); return; }
    pending.current = true; setBusy(true);
    try {
      const result = await importScriptShare(token);
      await onImported(result.count);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '導入失敗，請重試。');
      pending.current = false; setBusy(false);
    }
  }
  let validLink = false;
  try { parseScriptShareLink(value, window.location.origin); validLink = true; } catch { /* 等待完整有效連結。 */ }
  return <div className="confirm-dialog__backdrop">
    <section className="confirm-dialog script-share" role="dialog" aria-modal="true" aria-labelledby="script-import-title" aria-busy={busy} onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); if (!pending.current) onClose(); }
      if (event.key !== 'Tab') return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'));
      const first = items[0], last = items.at(-1);
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }}>
      <h2 id="script-import-title" className="confirm-dialog__title">導入劇本</h2>
      <p id="script-import-help">貼上分享連結後，請按「導入」確認，將劇本與圖片新增為自己的草稿。</p>
      <form onSubmit={event => { event.preventDefault(); void submit(value); }}>
        <label htmlFor="script-import-link">分享連結</label>
        <input id="script-import-link" ref={field} type="url" value={value} disabled={busy} aria-describedby="script-import-help" aria-invalid={Boolean(error)} placeholder="貼上劇本分享連結" onChange={event => { setValue(event.target.value); setError(''); }} onPaste={event => {
          event.preventDefault();
          if (pending.current) return;
          const link = event.clipboardData.getData('text').trim();
          setValue(link);
          try { parseScriptShareLink(link, window.location.origin); setError(''); }
          catch (reason) { setError((reason as Error).message); }
        }} />
        <p role={error ? 'alert' : 'status'}>{error || (busy ? '正在導入劇本與圖片，請稍候…' : '')}</p>
        <div className="confirm-dialog__actions">
          <button type="button" className="confirm-dialog__button" disabled={busy} onClick={onClose}>取消</button>
          <button type="submit" className="confirm-dialog__button confirm-dialog__button--primary" disabled={busy || !validLink}>導入</button>
        </div>
      </form>
    </section>
  </div>;
}
