import { createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import { versionedImageUrl } from './script-image-url.js';

export async function scriptBackgrounds(db: Prisma.TransactionClient, roomId: string) {
  const room = await db.room.findUnique({ where: { id: roomId }, select: { gmId: true, scriptId: true } });
  if (!room) return [];
  const script = await db.script.findFirst({
    where: { id: room.scriptId, ownerId: room.gmId, deletedAt: null },
    select: { id: true, ownerId: true, content: true },
  });
  const content = script?.content;
  if (!script || !content || typeof content !== 'object' || Array.isArray(content) || !Array.isArray(content.scenes)) return [];
  const chapters = Array.isArray(content.chapters) ? content.chapters : [];
  const chapterOrder = new Map(chapters.flatMap((chapter, index) => chapter && typeof chapter === 'object' && !Array.isArray(chapter) && typeof chapter.id === 'string' ? [[chapter.id, index] as const] : []));
  const chapterIndex = (scene: Prisma.JsonValue) => scene && typeof scene === 'object' && !Array.isArray(scene) && typeof scene.chapterId === 'string' ? chapterOrder.get(scene.chapterId) ?? 0 : 0;
  return [...content.scenes].sort((left, right) => chapterIndex(left) - chapterIndex(right)).flatMap((scene) => {
    if (!scene || typeof scene !== 'object' || Array.isArray(scene) || scene.parentId ||
        typeof scene.id !== 'string' || typeof scene.name !== 'string' || typeof scene.imageUrl !== 'string') return [];
    const imageUrl = versionedImageUrl(scene.imageUrl);
    const filename = /^\/api\/v1\/scripts\/images\/([0-9a-f-]{36}\.(?:png|jpg|webp))$/.exec(imageUrl)?.[1];
    if (!filename && !/^https?:\/\//i.test(imageUrl)) return [];
    const hash = createHash('sha256').update(JSON.stringify([roomId, script.id, scene.id])).digest('hex').slice(0, 32);
    const id = hash.replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5');
    return [{ id, name: scene.name, category: 'background', imageUrl, filename, ownerId: script.ownerId }];
  });
}

/** Called inside the room start transaction, before its single version increment. */
export async function initializeOpeningBackground(tx: Prisma.TransactionClient, roomId: string) {
  const current = await tx.roomScene.findUnique({ where: { roomId } });
  if (current?.backgroundAssetId) return;
  const first = (await scriptBackgrounds(tx, roomId))[0];
  if (!first) return;
  const data = { backgroundAssetId: first.id, caption: first.name.slice(0, 50) };
  await tx.roomScene.upsert({ where: { roomId }, create: { roomId, ...data }, update: data });
}
