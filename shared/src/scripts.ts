/** JSON contracts for script APIs. These types contain no Prisma dependencies. */
export type ScriptApiStatus = 'draft' | 'published' | 'in-progress' | 'completed';
export interface ScriptChapterContent { id: string; name: string; notes: string }
export interface ScriptActionContent { id: string; action: string; content: string }
export interface ScriptSceneContent extends ScriptChapterContent {
  chapterId?: string;
  parentId?: string | null;
  imageUrl?: string;
  actions?: ScriptActionContent[];
}
export interface ScriptNpcContent extends ScriptChapterContent { imageUrl?: string }
export interface ScriptContent {
  chapters: ScriptChapterContent[];
  scenes: ScriptSceneContent[];
  npcs: ScriptNpcContent[];
}
export interface ScriptApiSummary {
  id: string;
  ownerId: string;
  title: string;
  ruleSystem: string;
  category: string;
  synopsis: string;
  coverUrl: string | null;
  tags: string[];
  playerMin: number | null;
  playerMax: number | null;
  estimatedHoursMin: number | null;
  estimatedHoursMax: number | null;
  sceneCount: number;
  status: ScriptApiStatus;
  createdAt: string;
  updatedAt: string;
}
export interface ScriptApiDetail extends ScriptApiSummary { content: ScriptContent }
export interface ScriptApiList {
  items: ScriptApiSummary[];
  page: number;
  pageSize: number;
  total: number;
}
export interface ScriptApiFavorites { ids: string[] }
export type ScriptApiWrite = Partial<Pick<ScriptApiSummary,
  'title' | 'ruleSystem' | 'category' | 'synopsis' | 'coverUrl' | 'tags' |
  'playerMin' | 'playerMax' | 'estimatedHoursMin' | 'estimatedHoursMax'>> & {
  content?: ScriptContent;
  publish?: boolean;
};
