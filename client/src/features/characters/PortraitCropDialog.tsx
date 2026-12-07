import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import './PortraitCropDialog.css';

// 「調整肖像」視窗（character-sheet「Character portrait」、design「上傳前在瀏覽器裁切肖像」）。
// 圖片放在固定 3:4 的框後面，可以拖曳、方向鍵移動，用滑桿或滑鼠滾輪縮放 1×–4×；
// 圖片永遠蓋滿整個框。按「確定」把框住的範圍輸出成 600 × 800 的 JPEG。
//
// 用 <dialog> 的 showModal 顯示：身分分頁在縮放過的筆記本裡（transform），
// 一般的 position: fixed 會被困在筆記本裡；放到 body 再 showModal 才會蓋住整個畫面。

/** 輸出尺寸（3:4）。 */
const OUTPUT_WIDTH = 600;
const OUTPUT_HEIGHT = 800;
const FRAME_RATIO = OUTPUT_WIDTH / OUTPUT_HEIGHT;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
/** 方向鍵每按一下移動的距離（框寬的比例）。 */
const KEY_STEP = 0.03;
const JPEG_QUALITY = 0.9;

interface Crop {
  zoom: number;
  /** 框的中心對到圖片的哪個位置（0–1，以圖片寬、高為單位）。 */
  centerX: number;
  centerY: number;
}

/**
 * 圖片顯示的寬、高是框寬、框高的幾倍。zoom = 1 時剛好蓋滿框（短的一邊對齊框）。
 * 用比例算，框實際多大都一樣。
 */
function coverSize(image: HTMLImageElement, zoom: number) {
  const imageRatio = image.naturalWidth / image.naturalHeight;
  return {
    width: zoom * Math.max(1, imageRatio / FRAME_RATIO),
    height: zoom * Math.max(1, FRAME_RATIO / imageRatio),
  };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 讓圖片永遠蓋滿框：框的一半不能超出圖片邊緣。 */
function clampCrop(image: HTMLImageElement, crop: Crop): Crop {
  const zoom = clamp(crop.zoom, MIN_ZOOM, MAX_ZOOM);
  const size = coverSize(image, zoom);
  const halfX = 0.5 / size.width;
  const halfY = 0.5 / size.height;
  return {
    zoom,
    centerX: clamp(crop.centerX, halfX, 1 - halfX),
    centerY: clamp(crop.centerY, halfY, 1 - halfY),
  };
}

/** 把框住的範圍畫到 600 × 800 的畫布，輸出 JPEG。 */
function exportCrop(image: HTMLImageElement, crop: Crop, background: string): Promise<Blob> {
  const size = coverSize(image, crop.zoom);
  const sourceWidth = image.naturalWidth / size.width;
  const sourceHeight = image.naturalHeight / size.height;
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT_WIDTH;
  canvas.height = OUTPUT_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('這個瀏覽器無法處理圖片'));
  // JPEG 沒有透明，PNG 的透明處填上底色
  context.fillStyle = background;
  context.fillRect(0, 0, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    image,
    crop.centerX * image.naturalWidth - sourceWidth / 2,
    crop.centerY * image.naturalHeight - sourceHeight / 2,
    sourceWidth,
    sourceHeight,
    0,
    0,
    OUTPUT_WIDTH,
    OUTPUT_HEIGHT,
  );
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('無法輸出圖片'))),
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

interface PortraitCropDialogProps {
  /** 使用者選的原圖（已檢查過格式與大小）。 */
  file: File;
  /** 按「確定」：裁好的 600 × 800 JPEG。 */
  onConfirm: (image: Blob) => void;
  /** 按「取消」或 Esc：保留原本的肖像。 */
  onCancel: () => void;
}

export default function PortraitCropDialog({ file, onConfirm, onCancel }: PortraitCropDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState<{ url: string; image: HTMLImageElement } | null>(null);
  const [crop, setCrop] = useState<Crop>({ zoom: 1, centerX: 0.5, centerY: 0.5 });
  const [error, setError] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  // 讀原圖
  useEffect(() => {
    // 開發模式的 StrictMode 會跑兩次 effect：第一次的網址被收回後會觸發 onerror，要忽略
    let isCurrent = true;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (isCurrent) setSource({ url, image });
    };
    image.onerror = () => {
      if (isCurrent) setError('無法讀取這張圖片，請換一張試試。');
    };
    image.src = url;
    return () => {
      isCurrent = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const image = source?.image ?? null;
  const update = (next: (current: Crop) => Crop) => {
    if (image) setCrop((current) => clampCrop(image, next(current)));
  };

  // 滑鼠滾輪縮放：要能 preventDefault，所以用原生的 non-passive 監聽
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !image) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0015);
      setCrop((current) => clampCrop(image, { ...current, zoom: current.zoom * factor }));
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => frame.removeEventListener('wheel', onWheel);
  }, [image]);

  /** 把螢幕上移動的像素換成 centerX／centerY 的變化。 */
  const moveBy = (dx: number, dy: number, frameWidth: number, frameHeight: number) => {
    if (!image) return;
    const size = coverSize(image, crop.zoom);
    update((current) => ({
      ...current,
      centerX: current.centerX - dx / (frameWidth * size.width),
      centerY: current.centerY - dy / (frameHeight * size.height),
    }));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!image) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    moveBy(event.clientX - drag.x, event.clientY - drag.y, rect.width, rect.height);
    dragRef.current = { ...drag, x: event.clientX, y: event.clientY };
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };

  const onFrameKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // 方向鍵和拖曳同方向：按左鍵，圖片往左移
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const step = KEY_STEP * rect.width;
    moveBy(move[0] * step, move[1] * step, rect.width, rect.height);
  };

  const confirm = async () => {
    if (!image || isExporting) return;
    setIsExporting(true);
    setError('');
    try {
      const background = getComputedStyle(document.documentElement)
        .getPropertyValue('--color-bg-panel')
        .trim();
      onConfirm(await exportCrop(image, crop, background || 'black'));
    } catch (exportError) {
      setError(exportError instanceof Error ? exportError.message : '無法輸出圖片');
      setIsExporting(false);
    }
  };

  const size = image ? coverSize(image, crop.zoom) : null;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="portrait-crop"
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Esc：交給 onCancel 關閉（由呼叫端拿掉這個元件）
        event.preventDefault();
        if (!isExporting) onCancel();
      }}
    >
      <h2 id={titleId} className="portrait-crop__title">
        調整肖像
      </h2>
      <p className="portrait-crop__hint">拖曳或用方向鍵移動圖片，用滑桿或滑鼠滾輪縮放。</p>

      <div
        ref={frameRef}
        className="portrait-crop__frame"
        tabIndex={0}
        role="group"
        aria-label="肖像範圍，可用方向鍵移動"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onFrameKeyDown}
      >
        {source && size ? (
          <img
            src={source.url}
            alt=""
            draggable={false}
            className="portrait-crop__image"
            style={{
              width: `${size.width * 100}%`,
              height: `${size.height * 100}%`,
              left: `${(0.5 - crop.centerX * size.width) * 100}%`,
              top: `${(0.5 - crop.centerY * size.height) * 100}%`,
            }}
          />
        ) : (
          !error && <span className="portrait-crop__loading">讀取中…</span>
        )}
      </div>

      <label className="portrait-crop__zoom">
        縮放
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={crop.zoom}
          disabled={!image}
          onChange={(event) =>
            update((current) => ({ ...current, zoom: Number(event.target.value) }))
          }
        />
        <output>{crop.zoom.toFixed(1)}×</output>
      </label>

      {error && (
        <p className="portrait-crop__error" role="alert">
          ⚠ {error}
        </p>
      )}

      <div className="portrait-crop__actions">
        <button
          type="button"
          className="portrait-crop__button"
          disabled={isExporting}
          onClick={onCancel}
        >
          取消
        </button>
        <button
          type="button"
          className="portrait-crop__button portrait-crop__button--primary"
          disabled={!image || isExporting}
          onClick={() => void confirm()}
        >
          {isExporting ? '處理中…' : '確定'}
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
