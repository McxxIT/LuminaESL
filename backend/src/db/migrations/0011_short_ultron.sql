ALTER TABLE "teacher_profiles" ADD COLUMN "google_refresh_token" text;--> statement-breakpoint
ALTER TABLE "teacher_profiles" ADD COLUMN "google_account_email" text;--> statement-breakpoint
ALTER TABLE "teacher_profiles" ADD COLUMN "google_connected_at" timestamp with time zone;