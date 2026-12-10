import { fileURLToPath } from 'node:url';

// 使用者上傳的檔案放在 server/uploads/（不進 git）。
// 網址放在 /api 底下，開發時 Vite 的 /api 轉發就讀得到，不用改 vite.config.ts。
// 部署方式決定後（AGENTS.md 待討論）可能改成雲端儲存。

/** server/uploads 的絕對路徑；src/ 和 dist/ 都在 server/ 底下一層，所以兩邊算出來一樣。 */
export const UPLOADS_DIR = fileURLToPath(new URL('../uploads/', import.meta.url));

/** 上傳檔案對外的網址開頭。 */
export const UPLOADS_URL = '/api/uploads';
