import type { ScriptApiSummary, ScriptApiDetail, ScriptContent } from '@takoyaki/shared';
import type { Script as StoredScript } from '../generated/prisma/client.js';
import { readImagePosition, validateScriptContent } from './script-validation.js';
import { versionedImageUrl } from './script-image-url.js';

function content(value: unknown): ScriptContent {
  validateScriptContent(value);
  const source = value as ScriptContent;
  const entry = (item: ScriptContent['chapters'][number]) => ({ id: item.id, name: item.name, notes: item.notes });
  return {
    chapters: source.chapters.map(entry),
    scenes: source.scenes.map(scene => ({ ...entry(scene),
      ...(typeof scene.chapterId === 'string' ? { chapterId: scene.chapterId } : {}),
      ...(scene.parentId === null || typeof scene.parentId === 'string' ? { parentId: scene.parentId } : {}),
      ...(typeof scene.imageUrl === 'string' ? { imageUrl: versionedImageUrl(scene.imageUrl) } : {}),
      ...(scene.actions ? { actions: scene.actions.map(action => ({ id: action.id, action: action.action, content: action.content })) } : {}),
    })),
    npcs: source.npcs.map(npc => {
      const imagePosition = readImagePosition(npc.imagePosition);
      return { ...entry(npc),
        ...(typeof npc.imageUrl === 'string' ? { imageUrl: versionedImageUrl(npc.imageUrl) } : {}),
        ...(imagePosition ? { imagePosition } : {}),
      };
    }),
  };
}

export function scriptSummary(value: StoredScript): ScriptApiSummary {
  const status = value.status === 'in_progress' ? 'in-progress' : value.status;
  const scenes = content(value.content).scenes;
  return {
    id: value.id, ownerId: value.ownerId, title: value.title, ruleSystem: value.ruleSystem,
    category: value.category, synopsis: value.synopsis,
    coverUrl: value.coverUrl ? versionedImageUrl(value.coverUrl) : null,
    tags: [...value.tags], playerMin: value.playerMin, playerMax: value.playerMax,
    estimatedHoursMin: value.estimatedHoursMin, estimatedHoursMax: value.estimatedHoursMax,
    sceneCount: scenes.filter(scene => !scene.parentId).length, status,
    createdAt: value.createdAt.toISOString(), updatedAt: value.updatedAt.toISOString(),
  };
}

export function scriptDetail(value: StoredScript): ScriptApiDetail {
  return { ...scriptSummary(value), content: content(value.content) };
}
