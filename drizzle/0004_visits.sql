ALTER TABLE "appointments" ADD COLUMN "call_result" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "called_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "called_by" integer;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "doctor" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "treatment_done" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "amount" integer;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "visit_notes" text;--> statement-breakpoint
ALTER TABLE "insights" ADD COLUMN "details" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "insights" ADD COLUMN "stale" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "concern" text;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "medical_history" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_called_by_users_id_fk" FOREIGN KEY ("called_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;