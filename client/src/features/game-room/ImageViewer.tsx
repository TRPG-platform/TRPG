import { useEffect, useRef } from 'react';

interface ImageViewerProps {
  src: string;
  onClose: () => void;
}

/**
 * 聊天附圖放大檢視：用原生 <dialog>，按 Esc、點圖片外面或右上角 × 關閉。
 * showModal() 會把焦點關在視窗裡，關閉後焦點回到原本點的縮圖。
 */
export default function ImageViewer({ src, onClose }: ImageViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);

  // 不在 cleanup 呼叫 close()：開發模式（StrictMode）會先卸載再掛載一次，
  // close() 觸發的 close 事件會晚一步送到，把剛打開的視窗又關掉。元件移除時 dialog 也會跟著消失。
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="game-room__image-viewer"
      aria-label="放大的圖片"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button type="button" className="game-room__image-viewer-close" aria-label="關閉" onClick={onClose}>
        ×
      </button>
      <img src={src} alt="訊息附圖" />
    </dialog>
  );
}
