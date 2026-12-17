-- CreateTable
CREATE TABLE "room_member_scenes" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "background_asset_id" UUID NOT NULL,
    "caption" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_member_scenes_pkey" PRIMARY KEY ("room_id","user_id")
);

-- CreateTable
CREATE TABLE "room_scene_overlays" (
    "room_id" UUID NOT NULL,
    "background_asset_id" UUID NOT NULL,
    "shown_portrait_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "shown_prop_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_scene_overlays_pkey" PRIMARY KEY ("room_id","background_asset_id")
);

-- CreateIndex
CREATE INDEX "room_member_scenes_room_id_background_asset_id_idx" ON "room_member_scenes"("room_id", "background_asset_id");

-- ===== 手動加的 CHECK 限制（Prisma 寫不出來） =====

-- 成員所在場景：標題最多 50 字（同 room_scenes）
ALTER TABLE "room_member_scenes"
  ADD CONSTRAINT "room_member_scenes_caption_check" CHECK (char_length("caption") <= 50);

-- 場景上的立繪與道具：最多 3 張立繪（同 room_scenes）
ALTER TABLE "room_scene_overlays"
  ADD CONSTRAINT "room_scene_overlays_portraits_check" CHECK ("shown_portrait_ids" IS NOT NULL AND cardinality("shown_portrait_ids") <= 3);
