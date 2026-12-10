-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "rooms" (
    "id" UUID NOT NULL,
    "room_code" VARCHAR(6) NOT NULL,
    "gm_id" UUID NOT NULL,
    "script_id" TEXT NOT NULL,
    "rule_system" TEXT NOT NULL,
    "max_players" INTEGER NOT NULL,
    "scheduled_at" TIMESTAMPTZ(3),
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'waiting',
    "settings" JSONB NOT NULL,
    "announcement" TEXT,
    "announcement_updated_at" TIMESTAMPTZ(3),
    "guide" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "room_members" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "character_id" UUID,
    "is_ready" BOOLEAN NOT NULL DEFAULT false,
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_members_pkey" PRIMARY KEY ("room_id","user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rooms_room_code_key" ON "rooms"("room_code");

-- AddForeignKey
ALTER TABLE "room_members" ADD CONSTRAINT "room_members_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "rooms"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- Prisma schema 無法表達的房號、狀態、玩家數與公告長度限制。
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_room_code_format" CHECK ("room_code" ~ '^[A-Z0-9]{6}$');
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_max_players_range" CHECK ("max_players" BETWEEN 1 AND 8);
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_status_valid" CHECK ("status" IN ('waiting', 'playing', 'ended'));
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_announcement_length" CHECK ("announcement" IS NULL OR char_length("announcement") <= 1000);
