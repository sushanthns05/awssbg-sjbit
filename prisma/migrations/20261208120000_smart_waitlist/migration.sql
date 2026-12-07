-- Smart waitlist. Additive only: new columns with defaults, no data rewritten, so it is safe to apply
-- to a database with live registrations and the previous app version keeps working against it.
-- AlterTable
ALTER TABLE "Event" ADD COLUMN "autoPromote" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Event" ADD COLUMN "claimWindowMinutes" INTEGER NOT NULL DEFAULT 120;
ALTER TABLE "Event" ADD COLUMN "selfRelease" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Event" ADD COLUMN "noShowRelease" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Event" ADD COLUMN "noShowReleaseAt" DATETIME;
ALTER TABLE "Event" ADD COLUMN "noShowReleasedAt" DATETIME;

-- AlterTable
ALTER TABLE "Registration" ADD COLUMN "offeredAt" DATETIME;
ALTER TABLE "Registration" ADD COLUMN "offerExpiresAt" DATETIME;
ALTER TABLE "Registration" ADD COLUMN "offerNonce" TEXT;
ALTER TABLE "Registration" ADD COLUMN "offerReminderSentAt" DATETIME;
ALTER TABLE "Registration" ADD COLUMN "releasedAt" DATETIME;
