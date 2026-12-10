interface PersonalNote { content: string; updatedAt: string | null }

async function request(code: string, init?: RequestInit): Promise<PersonalNote> {
  const response = await fetch(`/api/v1/rooms/${encodeURIComponent(code)}/notes/me`, init);
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(data?.error?.message ?? '備忘錄操作失敗。');
  }
  return response.json() as Promise<PersonalNote>;
}

export function loadPersonalNote(code: string, signal?: AbortSignal) {
  return request(code, { signal });
}

export function savePersonalNote(code: string, content: string) {
  return request(code, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content }) });
}
