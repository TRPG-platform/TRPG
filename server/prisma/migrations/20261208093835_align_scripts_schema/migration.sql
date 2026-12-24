-- CreateEnum
CREATE TYPE "ScriptStatus" AS ENUM ('draft', 'published', 'in-progress', 'completed');

-- CreateTable
CREATE TABLE "scripts" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "rule_system" TEXT NOT NULL DEFAULT 'CoC 7e',
    "category" TEXT NOT NULL DEFAULT '',
    "synopsis" TEXT NOT NULL DEFAULT '',
    "cover_url" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "player_min" INTEGER,
    "player_max" INTEGER,
    "estimated_hours_min" INTEGER,
    "estimated_hours_max" INTEGER,
    "status" "ScriptStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "scripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "script_favorites" (
    "user_id" UUID NOT NULL,
    "script_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "script_favorites_pkey" PRIMARY KEY ("user_id","script_id")
);

-- CreateIndex
CREATE INDEX "scripts_owner_id_updated_at_idx" ON "scripts"("owner_id", "updated_at");

-- CreateIndex
CREATE INDEX "scripts_owner_id_created_at_idx" ON "scripts"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "scripts_owner_id_status_idx" ON "scripts"("owner_id", "status");

-- CreateIndex
CREATE INDEX "script_favorites_script_id_idx" ON "script_favorites"("script_id");

-- AddForeignKey
ALTER TABLE "script_favorites" ADD CONSTRAINT "script_favorites_script_id_fkey" FOREIGN KEY ("script_id") REFERENCES "scripts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
