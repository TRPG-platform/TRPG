import type { Prisma } from '../generated/prisma/client.js';

// Existing database references are upgraded on output; no destructive rewrite.
export function versionedImageUrl(value: string): string {
  return value.replace(/^\/api\/(?:v1\/)?script-images\//, '/api/v1/scripts/images/');
}

export function versionedContent(value: Prisma.JsonValue): Prisma.JsonValue {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const result = { ...value };
  for (const key of ['scenes', 'npcs']) {
    const entries = result[key];
    if (!Array.isArray(entries)) continue;
    result[key] = entries.map(entry => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return entry;
      return { ...entry, ...(typeof entry.imageUrl === 'string' ? { imageUrl: versionedImageUrl(entry.imageUrl) } : {}) };
    });
  }
  return result;
}
