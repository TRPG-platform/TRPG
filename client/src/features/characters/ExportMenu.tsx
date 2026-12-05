import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

export type ExportFormat = 'pdf' | 'xlsx';

const OPTIONS: { format: ExportFormat; label: string }[] = [
  { format: 'pdf', label: 'PDF（列印）' },
  { format: 'xlsx', label: 'Excel（.xlsx）' },
];

/**
 * 「匯出角色卡」按鈕：按下後選格式（character-sheet「Export a character」，#108）。
 * Esc 或點選單外面會關掉；用鍵盤開啟時焦點移到第一個選項，上下鍵切換。
 */
export default function ExportMenu({ onExport }: { onExport: (format: ExportFormat) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    ref.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const closeOutside = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setIsOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    return () => document.removeEventListener('mousedown', closeOutside);
  }, [isOpen]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
      buttonRef.current?.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    items.at((index + step) % items.length)?.focus();
  };

  return (
    <div className="characters__export" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        className="characters__button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((value) => !value)}
      >
        匯出角色卡
      </button>
      {isOpen && (
        <div className="characters__export-menu" role="menu" onKeyDown={onMenuKeyDown}>
          {OPTIONS.map(({ format, label }) => (
            <button
              key={format}
              type="button"
              role="menuitem"
              className="characters__export-item"
              onClick={() => {
                setIsOpen(false);
                onExport(format);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
