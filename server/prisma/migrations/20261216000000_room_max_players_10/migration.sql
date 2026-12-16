-- 房間玩家上限從 8 人放寬到 10 人，和劇本的適用人數 1–10 一致（不含 GM）。
-- Prisma schema 無法表達範圍限制，所以手動換掉原本的 CHECK；現有房間都在 1–8 內，不受影響。
ALTER TABLE "rooms" DROP CONSTRAINT "rooms_max_players_range";
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_max_players_range" CHECK ("max_players" BETWEEN 1 AND 10);
