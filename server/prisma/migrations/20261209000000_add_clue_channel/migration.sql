-- This is an empty migration.
-- Prisma cannot represent this CHECK constraint. Extend it without changing existing rows.
BEGIN;
ALTER TABLE "messages" DROP CONSTRAINT "messages_channel_check";
ALTER TABLE "messages" ADD CONSTRAINT "messages_channel_check"
  CHECK ("channel" IN ('main', 'ooc', 'whisper', 'clue'));
COMMIT;
