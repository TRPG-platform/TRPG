-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "image_id" UUID,
ADD COLUMN     "image_mime_type" TEXT;

-- 手動加的 CHECK（Prisma 寫不出來）：
-- 附圖的 id 和格式要嘛都有、要嘛都沒有；格式只能是 JPG、PNG、WebP、GIF
ALTER TABLE "messages" ADD CONSTRAINT "messages_image_check" CHECK (
  ("image_id" IS NULL AND "image_mime_type" IS NULL) OR
  ("image_id" IS NOT NULL AND "image_mime_type" IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif'))
);
