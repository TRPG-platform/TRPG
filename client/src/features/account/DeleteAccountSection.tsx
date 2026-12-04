import { useId, useState } from 'react';
import DeleteAccountDialog from './DeleteAccountDialog';

/** 刪除帳號：橫跨整排放在最下面，說明在左、按鈕在右，按鈕打開確認彈窗。 */
export default function DeleteAccountSection({ email }: { email: string }) {
  const headingId = useId();
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  return (
    <section
      className="account__card account__card--danger account__card--wide"
      aria-labelledby={headingId}
    >
      <div>
        <h2 id={headingId}>刪除帳號</h2>
        <p className="account__description">
          刪除後無法復原：你的角色卡和劇本會全部刪除，你參與中的房間也會受影響。
        </p>
      </div>
      <button type="button" className="account__danger" onClick={() => setIsDialogOpen(true)}>
        刪除帳號
      </button>

      {isDialogOpen && <DeleteAccountDialog email={email} onClose={() => setIsDialogOpen(false)} />}
    </section>
  );
}
