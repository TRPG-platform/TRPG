// Database-independent rules; HTTP/authentication adapters are not wired yet.
const statuses = ['draft', 'published', 'in-progress', 'completed'] as const;

/** Saving/publishing cannot start or finish a game. */
export function resolveScriptStatus(current: unknown, publish: unknown) {
  if (publish !== undefined && typeof publish !== 'boolean') {
    throw new Error('publish must be a boolean');
  }
  if (current !== undefined && !statuses.some((status) => status === current)) {
    throw new Error('Invalid stored script status');
  }
  const status = current ?? 'draft';
  return publish === true && status === 'draft' ? 'published' : status;
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function entries(value: unknown, path: string): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array`);
  const ids = new Set<string>();
  return value.map((entry: unknown) => {
    if (!object(entry) || typeof entry.id !== 'string' || !entry.id.trim()) {
      throw new Error(`${path} entries require an id`);
    }
    if (ids.has(entry.id)) throw new Error(`${path} contains duplicate ids`);
    ids.add(entry.id);
    return entry;
  });
}

function text(entry: Record<string, unknown>, fields: string[], path: string) {
  for (const field of fields) {
    if (typeof entry[field] !== 'string') throw new Error(`${path}.${field} must be a string`);
  }
}

/** Validate complete editor content without mutating it or choosing a DB schema. */
export function validateScriptContent(value: unknown): void {
  if (!object(value)) throw new Error('content must be an object');
  const chapters = entries(value.chapters, 'chapters');
  const scenes = entries(value.scenes, 'scenes');
  const npcs = entries(value.npcs, 'npcs');
  for (const entry of [...chapters, ...scenes, ...npcs]) {
    text(entry, ['name', 'notes'], 'entry');
  }
  const chapterIds = new Set(chapters.map(chapter => chapter.id));
  const sceneById = new Map(scenes.map((scene) => [scene.id, scene]));
  for (const scene of scenes) {
    if (scene.chapterId !== undefined && (typeof scene.chapterId !== 'string' || !chapterIds.has(scene.chapterId))) {
      throw new Error('Scenes require an existing chapter');
    }
    if (scene.parentId !== undefined && scene.parentId !== null) {
      const parent = sceneById.get(scene.parentId);
      if (typeof scene.parentId !== 'string' || scene.parentId === scene.id ||
        !parent || (parent.parentId !== undefined && parent.parentId !== null)) {
        throw new Error('Investigation locations require a top-level parent scene');
      }
    }
    if (scene.parentId) {
      const parent = sceneById.get(scene.parentId as string)!;
      const parentChapter = parent.chapterId ?? chapters[0]?.id;
      const childChapter = scene.chapterId ?? parentChapter;
      if (childChapter !== parentChapter) throw new Error('Investigation locations must belong to their parent chapter');
    }
    if (scene.actions !== undefined) {
      for (const action of entries(scene.actions, 'actions')) {
        text(action, ['action', 'content'], 'action');
      }
    }
  }
}
