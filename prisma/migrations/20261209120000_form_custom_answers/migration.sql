-- Answers to extra questions added in Admin → Forms. Additive only: one new column with a default on each
-- table, no data rewritten, so it is safe to apply to a database with live submissions and the previous
-- app version keeps working against it. (Production runs on Firestore, where older documents get the
-- same default when read.)
-- AlterTable
ALTER TABLE "Registration" ADD COLUMN "customAnswers" TEXT NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "VolunteerApplication" ADD COLUMN "customAnswers" TEXT NOT NULL DEFAULT '[]';
