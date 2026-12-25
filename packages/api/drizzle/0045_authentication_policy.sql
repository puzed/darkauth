DO $$
BEGIN
  CREATE TYPE "authentication_policy" AS ENUM ('default', 'otp', 'mfa', 'phishing_resistant');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN IF NOT EXISTS "authentication_policy" "authentication_policy" DEFAULT 'default' NOT NULL;
--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "authentication_policy" "authentication_policy" DEFAULT 'default' NOT NULL;
--> statement-breakpoint
UPDATE "clients" SET "authentication_policy" = 'otp' WHERE "require_two_factor" AND "authentication_policy" = 'default';
--> statement-breakpoint
UPDATE "organizations" SET "authentication_policy" = 'otp' WHERE "force_otp" AND "authentication_policy" = 'default';
