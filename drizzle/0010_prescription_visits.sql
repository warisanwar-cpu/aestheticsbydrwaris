ALTER TABLE "prescriptions" ADD COLUMN "first_visit" date;--> statement-breakpoint
ALTER TABLE "prescriptions" ADD COLUMN "coming_visits" jsonb DEFAULT '[]'::jsonb NOT NULL;