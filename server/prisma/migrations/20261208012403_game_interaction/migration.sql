-- 第五組「遊戲互動」：訊息、擲骰紀錄、房間場景、個人筆記 4 張表
-- 下面是 Prisma 從 schema.prisma「遊戲互動」段產生的；最後一段 CHECK 是手動加的（Prisma 寫不出 CHECK）。
-- 這一版先不加外鍵（房間、使用者、角色、素材是別組的 model，還沒合併進 dev），之後另外發 PR 補上。
-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "recipient_id" UUID,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMPTZ(3),
    "deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dice_rolls" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "roller_id" UUID NOT NULL,
    "character_id" UUID,
    "purpose" TEXT NOT NULL,
    "expression" TEXT NOT NULL,
    "dice_values" INTEGER[],
    "kept_values" INTEGER[],
    "total" INTEGER NOT NULL,
    "skill_id" TEXT,
    "skill_name" TEXT,
    "target" INTEGER,
    "difficulty" TEXT,
    "bonus_dice" INTEGER NOT NULL DEFAULT 0,
    "result_level" TEXT,
    "result_label" TEXT,
    "passed" BOOLEAN,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dice_rolls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_scenes" (
    "room_id" UUID NOT NULL,
    "background_asset_id" UUID,
    "caption" TEXT NOT NULL DEFAULT '',
    "shown_portrait_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "shown_prop_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_scenes_pkey" PRIMARY KEY ("room_id")
);

-- CreateTable
CREATE TABLE "notes" (
    "room_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notes_pkey" PRIMARY KEY ("room_id","owner_id")
);

-- CreateIndex
CREATE INDEX "messages_room_channel_idx" ON "messages"("room_id", "channel", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "dice_rolls_room_idx" ON "dice_rolls"("room_id", "created_at" DESC, "id" DESC);


-- ============================================================
-- 手動加的限制（Prisma 寫不出 CHECK，所以寫在這裡）
-- ============================================================

-- 訊息
ALTER TABLE "messages"
  ADD CONSTRAINT "messages_channel_check"   CHECK ("channel" IN ('main', 'ooc', 'whisper')),
  ADD CONSTRAINT "messages_body_check"      CHECK (char_length("body") <= 1000),
  -- 私訊一定要有收件人；其他頻道一定沒有
  ADD CONSTRAINT "messages_recipient_check" CHECK (("channel" = 'whisper') = ("recipient_id" IS NOT NULL)),
  -- 不能私訊自己
  ADD CONSTRAINT "messages_not_self_check"  CHECK ("recipient_id" IS NULL OR "recipient_id" <> "sender_id");

-- 擲骰紀錄
ALTER TABLE "dice_rolls"
  ADD CONSTRAINT "dice_rolls_purpose_check"      CHECK ("purpose" IN ('free', 'skill', 'sanity')),
  ADD CONSTRAINT "dice_rolls_result_level_check" CHECK ("result_level" IN ('best', 'positive', 'negative', 'worst')),
  -- Prisma 的陣列欄位在資料庫可以是 NULL，這裡補上「一定要有值」
  ADD CONSTRAINT "dice_rolls_values_check"       CHECK ("dice_values" IS NOT NULL AND "kept_values" IS NOT NULL),
  ADD CONSTRAINT "dice_rolls_difficulty_check"   CHECK ("difficulty" IN ('normal', 'hard', 'extreme')),
  -- 獎勵骰、懲罰骰最多 2 顆（規格 percentile-checks）
  ADD CONSTRAINT "dice_rolls_bonus_dice_check"   CHECK ("bonus_dice" BETWEEN -2 AND 2),
  -- 技能檢定一定有技能 id、技能名稱、難度、技能值、有沒有過；其他種類的擲骰一定不會全部都有
  ADD CONSTRAINT "dice_rolls_skill_check" CHECK (
    ("purpose" = 'skill') =
    ("skill_id" IS NOT NULL AND "skill_name" IS NOT NULL AND "difficulty" IS NOT NULL AND "target" IS NOT NULL AND "passed" IS NOT NULL)
  ),
  -- 一般擲骰沒有獎懲骰
  ADD CONSTRAINT "dice_rolls_free_bonus_check"   CHECK ("purpose" <> 'free' OR "bonus_dice" = 0);

-- 房間場景：最多 3 張立繪；標題最多 50 字
ALTER TABLE "room_scenes"
  ADD CONSTRAINT "room_scenes_portraits_check" CHECK ("shown_portrait_ids" IS NOT NULL AND cardinality("shown_portrait_ids") <= 3),
  ADD CONSTRAINT "room_scenes_caption_check"   CHECK (char_length("caption") <= 50);

-- 個人筆記：最多 5000 字
ALTER TABLE "notes"
  ADD CONSTRAINT "notes_content_check" CHECK (char_length("content") <= 5000);
