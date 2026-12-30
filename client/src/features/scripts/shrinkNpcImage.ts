// NPC 圖片上傳前先縮小：聊天頭像只有約 40px，場景立繪最長邊也只畫到 480px（portraitBounds.ts），
// 存原圖只會讓每位玩家多下載好幾倍。原本的檔案不會被改到。

/** 縮小後的最長邊；是立繪的兩倍，高解析度螢幕和切掉透明空白後仍然清楚 */
export const MAX_NPC_IMAGE_SIDE = 960;
const QUALITY = 0.85;

/** 等比例縮到最長邊不超過上限；本來就比較小時維持原尺寸 */
export function shrunkSize(width: number, height: number) {
  const scale = Math.min(1, MAX_NPC_IMAGE_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, QUALITY));

/** 縮小並轉成 WebP，保留透明背景。轉完沒有比較小時用原檔 */
export async function shrinkNpcImage(file: File): Promise<File> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('無法讀取這張圖片，請換一張。');
  });
  const canvas = document.createElement('canvas');
  Object.assign(canvas, shrunkSize(image.width, image.height));
  const context = canvas.getContext('2d');
  if (!context) return file;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  let blob = await encode(canvas, 'image/webp');
  // Safari 不能輸出 WebP，會改給 PNG；照片（JPG）轉成 PNG 反而更大，所以另外轉回 JPG
  if (blob?.type !== 'image/webp' && file.type === 'image/jpeg') blob = await encode(canvas, 'image/jpeg');
  return blob && blob.size < file.size ? new File([blob], file.name, { type: blob.type }) : file;
}
