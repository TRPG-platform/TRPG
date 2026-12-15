-- CreateTable
CREATE TABLE "room_scene_access" (
    "room_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "background_asset_id" UUID NOT NULL,
    "is_visited" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "room_scene_access_pkey" PRIMARY KEY ("room_id","user_id","background_asset_id")
);
