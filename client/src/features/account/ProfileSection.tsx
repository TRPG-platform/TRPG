import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import UserAvatar from '../../components/UserAvatar';
import {
  AVATAR_TYPES,
  MAX_AVATAR_BYTES,
  type MyAccount,
  removeAvatar,
  updateDisplayName,
  uploadAvatar,
} from '../../data/account';

const MAX_DISPLAY_NAME_LENGTH = 20;

/** 用 Array.from 算字數，表情符號之類的字才不會被算成兩個（和註冊表單相同）。 */
const countCharacters = (text: string) => Array.from(text.trim()).length;

/** 「2026-11-21 加入」：用使用者所在時區的日期。 */
function formatJoinDate(iso: string) {
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const MESSAGES = {
  avatar: '頭像需為 JPG、PNG 或 WebP，最大 5 MB',
  displayName: '暱稱需為 1–20 個字',
} as const;

/** 個人資料：上傳頭像、修改顯示名稱。 */
export default function ProfileSection({ account }: { account: MyAccount }) {
  const headingId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(account.displayName);
  const [nameError, setNameError] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const [status, setStatus] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  async function changeAvatar(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setStatus('');
    try {
      if (!AVATAR_TYPES.includes(file.type) || file.size > MAX_AVATAR_BYTES) {
        setAvatarError(MESSAGES.avatar);
        return;
      }
      setAvatarError('');
      await uploadAvatar(file);
      setStatus('頭像已更新');
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : '上傳失敗，請再試一次。');
    } finally {
      // 上傳完才清空，同一個檔案再選一次也會觸發；太早清空檔案可能會讀不到
      input.value = '';
    }
  }

  async function clearAvatar() {
    setStatus('');
    setAvatarError('');
    try {
      await removeAvatar();
      setStatus('已移除頭像');
    } catch (error) {
      setAvatarError(error instanceof Error ? error.message : '移除失敗，請再試一次。');
    }
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('');
    const trimmed = displayName.trim();
    const length = countCharacters(trimmed);
    if (length < 1 || length > MAX_DISPLAY_NAME_LENGTH) {
      setNameError(MESSAGES.displayName);
      return;
    }
    setNameError('');
    setIsSaving(true);
    try {
      const saved = await updateDisplayName(trimmed);
      setDisplayName(saved.displayName);
      setStatus('名稱已儲存');
    } catch (error) {
      setNameError(error instanceof Error ? error.message : '儲存失敗，請再試一次。');
    } finally {
      setIsSaving(false);
    }
  }

  const isNameChanged = displayName.trim() !== account.displayName;
  const nameLength = countCharacters(displayName);

  return (
    <section className="account__card" aria-labelledby={headingId}>
      <div className="account__card-header">
        <h2 id={headingId}>個人資料</h2>
        <p className="account__hint">{formatJoinDate(account.createdAt)} 加入</p>
      </div>

      <div className="account__avatar-row">
        <UserAvatar size={72} />
        <div className="account__avatar-actions">
          <div className="account__buttons">
            <button
              type="button"
              className="account__secondary"
              onClick={() => fileRef.current?.click()}
            >
              更換頭像
            </button>
            {account.avatarUrl && (
              <button type="button" className="account__text-button" onClick={clearAvatar}>
                移除頭像
              </button>
            )}
          </div>
          <p className="account__hint">JPG、PNG 或 WebP，最大 5 MB</p>
          {avatarError && (
            <p className="account__error" role="alert">
              {avatarError}
            </p>
          )}
        </div>
        <input
          ref={fileRef}
          type="file"
          accept={AVATAR_TYPES.join(',')}
          hidden
          aria-label="選擇頭像圖片"
          onChange={changeAvatar}
        />
      </div>

      <form className="account__form" onSubmit={saveName} noValidate>
        <div className="account__field">
          <div className="account__label-row">
            <label htmlFor="account-display-name">顯示名稱</label>
            <span
              id="account-display-name-count"
              className={`account__count${nameLength > MAX_DISPLAY_NAME_LENGTH ? ' account__count--over' : ''}`}
            >
              {nameLength} / {MAX_DISPLAY_NAME_LENGTH}
            </span>
          </div>
          {/* 輸入框和儲存按鈕排同一列，整頁才放得進一個畫面 */}
          <div className="account__input-row">
            <input
              id="account-display-name"
              value={displayName}
              autoComplete="nickname"
              aria-invalid={nameError ? true : undefined}
              aria-describedby={
                nameError
                  ? 'account-display-name-count account-display-name-error'
                  : 'account-display-name-count'
              }
              onChange={(event) => {
                setDisplayName(event.target.value);
                setNameError('');
                setStatus('');
              }}
            />
            <button
              type="submit"
              className="account__primary"
              disabled={!isNameChanged || isSaving}
            >
              {isSaving ? '儲存中…' : '儲存'}
            </button>
          </div>
          {nameError && (
            <p id="account-display-name-error" className="account__error">
              {nameError}
            </p>
          )}
        </div>
      </form>

      <p className="account__status" role="status">
        {status}
      </p>
    </section>
  );
}
