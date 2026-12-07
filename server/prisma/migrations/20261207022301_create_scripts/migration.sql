-- CreateEnum
CREATE TYPE "ScriptStatus" AS ENUM ('draft', 'published', 'in-progress', 'completed');

-- CreateTable
CREATE TABLE "Script" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "ruleSystem" TEXT NOT NULL DEFAULT 'CoC 7e',
    "category" TEXT NOT NULL DEFAULT '',
    "synopsis" TEXT NOT NULL DEFAULT '',
    "coverUrl" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "playerMin" INTEGER,
    "playerMax" INTEGER,
    "estimatedHoursMin" INTEGER,
    "estimatedHoursMax" INTEGER,
    "status" "ScriptStatus" NOT NULL DEFAULT 'draft',
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Script_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Script_ownerId_updatedAt_idx" ON "Script"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "Script_ownerId_createdAt_idx" ON "Script"("ownerId", "createdAt");

-- CreateIndex
CREATE INDEX "Script_ownerId_status_idx" ON "Script"("ownerId", "status");
