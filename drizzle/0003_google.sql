CREATE TABLE "google_account" (
	"id" integer PRIMARY KEY NOT NULL,
	"refresh_token" text NOT NULL,
	"sheet_row" integer DEFAULT 1 NOT NULL,
	"calendar_token" text,
	"drive_since" timestamp with time zone,
	"status" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "drive_file_id" text;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_drive_file_id_unique" UNIQUE("drive_file_id");