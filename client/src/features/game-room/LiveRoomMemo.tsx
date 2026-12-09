import { useEffect, useState } from 'react';
import { loadPersonalNote, savePersonalNote } from '../../data/roomNotes';
import { ClueMemo } from './GameRoomPanels';

export default function LiveRoomMemo({ code }: { code: string }) {
  const [content, setContent] = useState<string | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setContent(null);
    setError(false);
    loadPersonalNote(code, controller.signal).then((note) => setContent(note.content)).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [code]);
  if (error) return <p role="alert">無法讀取個人備忘錄，請重新整理。</p>;
  if (content === null) return <p role="status">讀取備忘錄中…</p>;
  return <ClueMemo storageKey="" initialContent={content} onPersist={async (next) => { await savePersonalNote(code, next); }} />;
}
