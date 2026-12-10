import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { clearDeletedAccountSession } from '../../auth/session';
import { deleteMyAccount, listMyActiveRooms, type AccountRoom } from '../../data/account';
import AccountDialog from './AccountDialog';

/** Email 不分大小寫、忽略前後空白（和註冊、登入一致）。 */
const normalizeEmail = (value: string) => value.trim().toLowerCase();

/** 房名清單，例如「《夜行的圖書館》、《雪夜列車》」。 */
const roomTitles = (rooms: AccountRoom[]) => rooms.map((room) => `《${room.title}》`).join('、');

interface DeleteAccountDialogProps {
  email: string;
  onClose: () => void;
}

/**
 * 刪除帳號彈窗：先列出會發生什麼事（含受影響的房名），輸入登入 Email 才能刪除。
 * 一打開焦點在「取消」，避免一按 Enter 就刪掉。
 * 刪除後登出並回首頁；角色卡、劇本、房間、訊息的處理由伺服器負責（見 user-account 規格）。
 */
export default function DeleteAccountDialog({ email, onClose }: DeleteAccountDialogProps) {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<AccountRoom[] | null>(null);
  const [roomsError, setRoomsError] = useState('');
  const [typedEmail, setTypedEmail] = useState('');
  const [error, setError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    listMyActiveRooms(controller.signal)
      .then(setRooms)
      .catch((loadError: unknown) => {
        if (controller.signal.aborted) return;
        setRoomsError(loadError instanceof Error ? loadError.message : '讀取房間失敗。');
      });
    return () => controller.abort();
  }, []);

  const gmRooms = rooms?.filter((room) => room.role === 'gm') ?? [];
  const playerRooms = rooms?.filter((room) => room.role === 'pl') ?? [];
  const isConfirmed = normalizeEmail(typedEmail) === normalizeEmail(email);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isConfirmed) return;
    setIsDeleting(true);
    setError('');
    try {
      await deleteMyAccount();
      // 先回到首頁才登出；先登出的話，路由守衛會把還在 /account 的人導去登入頁。
      // flushSync 讓換頁立刻生效，不然登出時畫面可能還停在 /account。
      await navigate('/', { replace: true, flushSync: true });
      clearDeletedAccountSession();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : '刪除失敗，請再試一次。');
      setIsDeleting(false);
    }
  }

  return (
    <AccountDialog title="確定刪除帳號？" onClose={onClose} isBusy={isDeleting} isDanger>
      <form className="account__form" onSubmit={submit} noValidate>
        <ul className="account__warning">
          <li>你的角色卡和劇本會全部刪除，無法復原。</li>
          {rooms === null && !roomsError && <li>正在讀取你參與中的房間…</li>}
          {roomsError && <li>無法讀取你參與中的房間：{roomsError}</li>}
          {gmRooms.length > 0 && <li>你擔任 GM 的{roomTitles(gmRooms)}會直接結束。</li>}
          {playerRooms.length > 0 && <li>你會離開{roomTitles(playerRooms)}。</li>}
          <li>你發過的聊天訊息和擲骰紀錄會保留，名稱顯示為「已刪除的使用者」。</li>
        </ul>

        <div className="account__field">
          <label htmlFor="account-delete-email">請輸入你的登入 Email「{email}」以確認刪除</label>
          <input
            id="account-delete-email"
            type="email"
            autoComplete="off"
            value={typedEmail}
            onChange={(event) => setTypedEmail(event.target.value)}
          />
        </div>
        {error && (
          <p className="account__error" role="alert">
            {error}
          </p>
        )}
        <div className="account-dialog__actions">
          <button
            type="button"
            className="account__secondary"
            data-autofocus
            disabled={isDeleting}
            onClick={onClose}
          >
            取消
          </button>
          <button type="submit" className="account__danger" disabled={!isConfirmed || isDeleting}>
            {isDeleting ? '刪除中…' : '永久刪除帳號'}
          </button>
        </div>
      </form>
    </AccountDialog>
  );
}
