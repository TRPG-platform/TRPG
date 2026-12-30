import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { ImagePosition } from '@takoyaki/shared';
import {
  cropFrame,
  DEFAULT_IMAGE_POSITION,
  movePosition,
  npcObjectPosition,
} from '../../data/npcImagePosition';
import '../../components/ConfirmDialog.css';
import './NpcImagePositionDialog.css';

interface NpcImagePositionDialogProps {
  name: string;
  url: string;
  position: ImagePosition | undefined;
  /** 恢復預設後套用時是 undefined */
  onApply: (position: ImagePosition | undefined) => void;
  onCancel: () => void;
}

/** 方向鍵每按一次移動幾個百分點 */
const KEY_STEP = 2;
const KEYS: Record<string, number> = {
  ArrowUp: -KEY_STEP,
  ArrowLeft: -KEY_STEP,
  ArrowDown: KEY_STEP,
  ArrowRight: KEY_STEP,
};

/**
 * 調整 NPC 圖片在遊戲房露出哪一部分：在整張圖上拖曳 16:9 的框。
 * 只記住位置，不裁切原圖。
 */
export default function NpcImagePositionDialog({
  name,
  url,
  position: saved,
  onApply,
  onCancel,
}: NpcImagePositionDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<{ pointer: number; from: ImagePosition } | null>(null);
  const [position, setPosition] = useState(saved);
  const [natural, setNatural] = useState<{ width: number; height: number }>();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const current = position ?? DEFAULT_IMAGE_POSITION;
  const { axis, size } = natural ? cropFrame(natural.width, natural.height) : { axis: null, size: 1 };
  const objectPosition = npcObjectPosition(position);

  /** 游標在移動方向上的位置，和框可以移動的距離（像素） */
  function measure(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const length = axis === 'x' ? box.width : box.height;
    const pointer = axis === 'x' ? event.clientX - box.left : event.clientY - box.top;
    return { pointer, length, room: length * (1 - size) };
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!axis || event.button !== 0) return;
    const { pointer, length, room } = measure(event);
    const start = (room * current[axis]) / 100;
    let from = current;
    // 點在框外面時，先把框移到游標的位置
    if (pointer < start || pointer > start + length * size) {
      from = movePosition(current, axis, ((pointer - (length * size) / 2) / room) * 100 - current[axis]);
      setPosition(from);
    }
    drag.current = { pointer, from };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    if (!axis || !drag.current) return;
    const { pointer, room } = measure(event);
    setPosition(movePosition(drag.current.from, axis, ((pointer - drag.current.pointer) / room) * 100));
  }

  function stopDrag() {
    drag.current = null;
  }

  function moveByKey(event: KeyboardEvent<HTMLDivElement>) {
    const step = KEYS[event.key];
    if (!axis || !step) return;
    event.preventDefault();
    setPosition(movePosition(current, axis, step));
  }

  const ratio = natural ? natural.width / natural.height : 1;
  return (
    <dialog
      ref={dialog}
      className="npc-position"
      aria-labelledby="npc-position-title"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id="npc-position-title" className="confirm-dialog__title">
        調整「{name}」的顯示位置
      </h2>
      <p className="npc-position__hint">
        {!natural
          ? '讀取圖片中…'
          : axis
            ? `${axis === 'x' ? '左右' : '上下'}拖曳金色框，把臉放進框裡，也可以用方向鍵微調。原圖不會被裁切。`
            : '這張圖片剛好是 16:9，會完整顯示，不用調整。'}
      </p>
      <div className="npc-position__body">
        <div
          className="npc-position__stage"
          style={{ aspectRatio: ratio, width: `min(100%, 20rem, (100dvh - 17rem) * ${ratio})` }}
          role="slider"
          tabIndex={0}
          aria-label="顯示位置"
          aria-orientation={axis === 'x' ? 'horizontal' : 'vertical'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={axis ? current[axis] : 0}
          aria-disabled={!axis}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onKeyDown={moveByKey}
        >
          <img
            src={url}
            alt=""
            draggable={false}
            onLoad={({ currentTarget: image }) => setNatural({ width: image.naturalWidth, height: image.naturalHeight })}
          />
          {axis && (
            <span
              className="npc-position__frame"
              style={
                axis === 'x'
                  ? { top: 0, bottom: 0, width: `${size * 100}%`, left: `${(1 - size) * current.x}%` }
                  : { left: 0, right: 0, height: `${size * 100}%`, top: `${(1 - size) * current.y}%` }
              }
            />
          )}
        </div>
        <div className="npc-position__preview">
          <p>GM 素材庫</p>
          <img className="npc-position__tile" src={url} alt="" style={{ objectPosition }} />
          <p>聊天室頭像</p>
          <img className="npc-position__avatar" src={url} alt="" style={{ objectPosition }} />
        </div>
      </div>
      <div className="confirm-dialog__actions">
        <button
          type="button"
          className="confirm-dialog__button npc-position__reset"
          disabled={!axis || !position}
          onClick={() => setPosition(undefined)}
        >
          恢復預設
        </button>
        <button type="button" className="confirm-dialog__button" onClick={onCancel}>
          取消
        </button>
        <button
          type="button"
          className="confirm-dialog__button confirm-dialog__button--primary"
          disabled={!axis}
          onClick={() => onApply(position)}
        >
          套用
        </button>
      </div>
    </dialog>
  );
}
