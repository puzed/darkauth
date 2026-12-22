CREATE TABLE IF NOT EXISTS "otp_configs" (
  "cohort" text NOT NULL,
  "subject_id" text NOT NULL,
  "secret_enc" "bytea" NOT NULL,
  "verified" boolean DEFAULT false NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  "last_used_at" timestamp,
  "last_used_step" bigint,
  "failure_count" integer DEFAULT 0 NOT NULL,
  "locked_until" timestamp,
  CONSTRAINT "otp_configs_cohort_subject_id_pk" PRIMARY KEY("cohort","subject_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "otp_backup_codes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "cohort" text NOT NULL,
  "subject_id" text NOT NULL,
  "code_hash" text NOT NULL,
  "used_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "otp_configs" ADD COLUMN IF NOT EXISTS "pending_secret_enc" "bytea";
