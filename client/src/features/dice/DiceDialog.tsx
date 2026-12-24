import { useEffect, useRef, type ReactNode } from 'react';

export default function DiceDialog({
  title,
  isWide = false,
  onClose,
  children,
}: {
  title: string;
  isWide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={isWide ? 'dice-figma dice-figma--wide' : 'dice-figma'}
      aria-label={title}
      onCancel={onClose}
    >
      <header className="dice-figma__header">
        <div>
          <h2>{title}</h2>
          <small>DICE ROLLER · CoC 7th</small>
        </div>
        <button type="button" className="dice-figma__close" aria-label="關閉" onClick={onClose}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
