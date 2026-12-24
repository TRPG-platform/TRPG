-- CreateTable
CREATE TABLE "room_assets" (
    "id" UUID NOT NULL,
    "room_id" UUID NOT NULL,
    "uploader_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "room_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "room_assets_room_id_deleted_at_created_at_idx" ON "room_assets"("room_id", "deleted_at", "created_at");

