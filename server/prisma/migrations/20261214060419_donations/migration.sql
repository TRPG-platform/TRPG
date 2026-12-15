-- CreateEnum
CREATE TYPE "donation_status" AS ENUM ('pending', 'paid', 'failed');

-- CreateTable
CREATE TABLE "donations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "trade_no" VARCHAR(20) NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" "donation_status" NOT NULL DEFAULT 'pending',
    "provider_trade_no" TEXT,
    "paid_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "donations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "donations_trade_no_key" ON "donations"("trade_no");

-- CreateIndex
CREATE INDEX "donations_user_id_status_paid_at_idx" ON "donations"("user_id", "status", "paid_at");

-- AddForeignKey
ALTER TABLE "donations" ADD CONSTRAINT "donations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 手寫：Prisma 寫不出 CHECK 約束，後端也會先驗證，這裡是資料庫多一層保護
-- 金額：新台幣 10–999 的整數（donate-payment 規格「Start a donation」）
ALTER TABLE "donations" ADD CONSTRAINT "donations_amount_check" CHECK ("amount" BETWEEN 10 AND 999);
-- 綠界的 MerchantTradeNo：TK 加 18 個英數字，共 20 字
ALTER TABLE "donations" ADD CONSTRAINT "donations_trade_no_check" CHECK ("trade_no" ~ '^TK[0-9A-Za-z]{18}$');
-- 只有 paid 才有付款時間；paid 一定有付款時間
ALTER TABLE "donations" ADD CONSTRAINT "donations_paid_at_check" CHECK (("status" = 'paid') = ("paid_at" IS NOT NULL));
