import { useId, useState } from 'react';
import DeleteAccountDialog from './DeleteAccountDialog';

/** 刪除帳號：和上面的區塊分開，按鈕打開確認彈窗。 */
export default function DeleteAccountSection({ email }: { email: string }) {
  const headingId = useId();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  return (
    <section className="account__card account__card--danger" aria-labelledby={headingId}>
      <h2 id={headingId}>刪除帳號</h2>
      <p className="account__description">
        刪除後無法復原：你的角色卡和劇本會全部刪除，你參與中的房間也會受影響。
      </p>
      <button
        type="button"
        className="account__danger account__start"
        onClick={() => setIsDialogOpen(true)}
      >
        刪除帳號
      </button>

      {isDialogOpen && <DeleteAccountDialog email={email} onClose={() => setIsDialogOpen(false)} />}
    </section>
  );
}
