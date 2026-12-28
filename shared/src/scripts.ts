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
/**
 * 圖片放進比較小的框時要露出哪一部分：x、y 都是 0–100 的百分比，意思和 CSS 的 object-position 一樣
 * （0 = 最左／最上，100 = 最右／最下）。
 */
export interface ImagePosition { x: number; y: number }
export interface ScriptNpcContent extends ScriptChapterContent {
  imageUrl?: string;
  /** 沒有調整過就沒有這個欄位，畫面用預設位置 */
  imagePosition?: ImagePosition;
}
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
