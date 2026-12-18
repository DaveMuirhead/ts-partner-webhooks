-- CreateEnum
CREATE TYPE "event_status" AS ENUM ('received', 'processing', 'retrying', 'done', 'failed');

-- CreateTable
CREATE TABLE "stored_events" (
    "event_id" TEXT NOT NULL,
    "partner" TEXT NOT NULL,
    "partner_event" JSONB NOT NULL,
    "status" "event_status" NOT NULL DEFAULT 'received',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "outcomes" JSONB,
    "received_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "stored_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE INDEX "stored_events_status_idx" ON "stored_events"("status");
