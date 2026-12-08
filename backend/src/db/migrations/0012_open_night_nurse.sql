CREATE TABLE "google_meet_account" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"refresh_token" text,
	"account_email" text,
	"connected_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "google_meet_account_singleton" CHECK ("google_meet_account"."id" = 1)
);
