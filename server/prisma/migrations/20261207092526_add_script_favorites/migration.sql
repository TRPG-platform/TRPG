-- CreateTable
CREATE TABLE "ScriptFavorite" (
    "userId" TEXT NOT NULL,
    "scriptId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScriptFavorite_pkey" PRIMARY KEY ("userId","scriptId")
);

-- CreateIndex
CREATE INDEX "ScriptFavorite_scriptId_idx" ON "ScriptFavorite"("scriptId");

-- AddForeignKey
ALTER TABLE "ScriptFavorite" ADD CONSTRAINT "ScriptFavorite_scriptId_fkey" FOREIGN KEY ("scriptId") REFERENCES "Script"("id") ON DELETE CASCADE ON UPDATE CASCADE;
