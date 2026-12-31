import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { readScriptImage, storeScriptImage, validateScriptImage, SCRIPT_IMAGE_PREFIX } from '../../data/scriptImages';

interface ScriptEntryImageProps {
  image?: string;
  label: string;
  portrait?: boolean;
  compact?: boolean;
  required?: boolean;
  invalid?: boolean;
  onChange: (image: string | undefined) => void;
  onBusyChange: (change: number) => void;
  /** 上傳前先處理圖片（例如縮小） */
  prepare?: (file: File) => Promise<File>;
  /** 有傳時多一顆「調整顯示位置」，按下時給目前圖片的網址 */
  onAdjust?: (url: string) => void;
}

export default function ScriptEntryImage({
  image, label, portrait = false, compact = false, required = false, invalid = false, onChange, onBusyChange, prepare, onAdjust,
}: ScriptEntryImageProps) {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    let isCancelled = false;
    let objectUrl = '';
    setError('');
    setUrl(image?.startsWith(SCRIPT_IMAGE_PREFIX) ? '' : image ?? '');
    if (image?.startsWith(SCRIPT_IMAGE_PREFIX)) {
      readScriptImage(image).then((blob) => {
        if (isCancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }).catch((reason: unknown) => {
        if (!isCancelled) setError(reason instanceof Error ? reason.message : '圖片讀取失敗。');
      });
    }
    return () => {
      isCancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [image]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || isBusy) return;
    setIsBusy(true);
    setError('');
    onBusyChange(1);
    try {
      validateScriptImage(file);
      const imageId = await storeScriptImage(prepare ? await prepare(file) : file);
      onChange(imageId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '圖片上傳失敗，請重新選擇。');
    } finally {
      setIsBusy(false);
      onBusyChange(-1);
    }
  }

  return (
    <div className={`script-editor__entry-image${compact ? ' script-editor__entry-image--compact' : ''}`}>
      <span className={compact ? 'script-editor__sr-only' : undefined}>{label}{required && <span className="script-editor__required-mark" aria-hidden="true">＊</span>}</span>
      <button
        type="button"
        className={`script-editor__image-upload${portrait ? ' script-editor__image-upload--portrait' : ''}`}
        aria-invalid={invalid}
        aria-describedby={invalid ? 'script-required-message' : undefined}
        aria-label={`${image ? '更換' : '上傳'}${label}`}
        title={`${image ? '更換' : '上傳'}${label}（JPG、PNG、WebP，每張最多 2 MB）`}
        disabled={isBusy}
        onClick={() => input.current?.click()}
      >
        {url ? <img src={url} alt={label} onError={() => setError('無法顯示圖片，請重新上傳。')} /> :
          <span>{isBusy ? '儲存中…' : image ? '讀取中…' : compact ? '＋' : `＋ 上傳${label}`}</span>}
      </button>
      <input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={upload} />
      <div className="script-editor__image-actions">
        <small>JPG、PNG、WebP，每張最多 2 MB</small>
        {image && <button type="button" disabled={isBusy} onClick={() => onChange(undefined)}>移除圖片</button>}
        {onAdjust && url && !error && <button type="button" disabled={isBusy} onClick={() => onAdjust(url)}>調整顯示位置</button>}
      </div>
      {error && <p className="script-editor__entry-error" role="alert">{error}</p>}
    </div>
  );
}
