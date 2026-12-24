import { dataSource } from './index';
import { uploadScriptImage } from './scriptImageUpload';
const databaseName = 'takoyaki-script-images';
const storeName = 'images';
export const SCRIPT_IMAGE_PREFIX = 'script-image:';
const maxImageBytes = 2 * 1024 * 1024;

export function validateScriptImage(file: Pick<File, 'type' | 'size'>) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size <= 0 || file.size > maxImageBytes) {
    throw new Error('請選擇 2 MB 以下的 JPG、PNG 或 WebP 圖片。');
  }
}

function openImageDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('瀏覽器目前無法使用圖片儲存空間。'));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    let isBlocked = false;
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName);
      }
    };
    request.onsuccess = () => {
      if (isBlocked) { request.result.close(); return; }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(new Error('無法開啟圖片儲存空間，請確認瀏覽器設定。'));
    request.onblocked = () => {
      isBlocked = true;
      reject(new Error('圖片儲存空間正由其他分頁使用，請稍後再試。'));
    };
  });
}

export async function storeScriptImage(file: File): Promise<string> {
  validateScriptImage(file);
  if (dataSource === 'api') return uploadScriptImage(file, 'entry');
  const db = await openImageDatabase();
  const key = `${SCRIPT_IMAGE_PREFIX}${crypto.randomUUID()}`;
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(file, key);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(new Error('圖片儲存失敗，請確認瀏覽器是否有可用空間。'));
      transaction.onerror = () => reject(new Error('圖片儲存失敗，請重新選擇圖片。'));
    });
    return key;
  } finally {
    db.close();
  }
}

export async function readScriptImage(key: string): Promise<Blob> {
  const db = await openImageDatabase();
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).get(key);
      request.onsuccess = () => {
        if (request.result instanceof Blob) resolve(request.result);
        else reject(new Error('找不到這張圖片，請重新上傳。'));
      };
      request.onerror = () => reject(new Error('圖片讀取失敗，請重新上傳。'));
      transaction.onabort = () => reject(new Error('圖片讀取中斷，請稍後再試。'));
    });
  } finally {
    db.close();
  }
}
