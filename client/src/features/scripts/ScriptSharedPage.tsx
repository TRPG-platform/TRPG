import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { loginPath, useSignedIn } from '../../auth/session';
import TopNav from '../../components/TopNav';
import { importScriptShare, importScriptShareAfterLogin, readScriptShare } from '../../data/scriptTransfer';
import './script-transfer.css';

export default function ScriptSharedPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const signedIn = useSignedIn();
  const location = useLocation();
  const resume = new URLSearchParams(location.search).get('import') === '1';
  const loginToImport = () => navigate(loginPath(`/scripts/shared/${token}?import=1`));
  const [titles, setTitles] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setTitles(null); setError('');
    readScriptShare(token, controller.signal).then(value => { if (!controller.signal.aborted) setTitles(value.titles); }).catch(reason => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : '無法取得分享劇本。'); });
    return () => controller.abort();
  }, [token]);
  useEffect(() => {
    if (!signedIn || !resume || !titles || pending.current) return;
    pending.current = true; setIsBusy(true); setError('');
    void importScriptShareAfterLogin(token).then(result => {
      navigate('/scripts', { replace: true, state: { scriptImportCount: result.count } });
    }).catch(reason => {
      setError(reason instanceof Error ? reason.message : '導入失敗，請重試。');
      setIsBusy(false);
    });
  }, [signedIn, resume, titles, token, navigate]);
  return <div className="figma-layout"><TopNav current="scripts" /><main className="script-shared-page">
    <h1>接收分享劇本</h1>
    <p>確認後會複製劇本、封面、場景及 NPC 圖片到自己的劇本庫，狀態為草稿。同名劇本也不會被覆寫。</p>
    {error && <p role="alert">{error}</p>}
    {!titles && !error && <p role="status">讀取分享內容中…</p>}
    {titles && <ul>{titles.map((title, i) => <li key={i}>{title}</li>)}</ul>}
    <div className="script-library-actions">
      {signedIn ? <Link to="/scripts">返回劇本庫</Link> : <button type="button" disabled={!titles || isBusy} onClick={loginToImport}>登入並返回劇本庫</button>}
      <button className="script-library-actions__primary" type="button" disabled={!titles || isBusy} onClick={async () => {
        if (!signedIn) { loginToImport(); return; }
        if (pending.current && isBusy) return;
        pending.current = true; setIsBusy(true); setError('');
        try { const result = await importScriptShare(token); navigate('/scripts', { replace: true, state: { scriptImportCount: result.count } }); }
        catch (reason) { setError(reason instanceof Error ? reason.message : '複製失敗，請重試。'); pending.current = false; setIsBusy(false); }
      }}>{isBusy ? '複製中…' : '加入我的劇本庫'}</button>
    </div>
  </main></div>;
}
