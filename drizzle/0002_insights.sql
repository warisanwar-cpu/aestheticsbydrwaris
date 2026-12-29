CREATE TABLE "insights" (
	"patient_id" integer PRIMARY KEY NOT NULL,
	"summary" text,
	"interest" text,
	"treatments" text[] NOT NULL,
	"topics" text[] NOT NULL,
	"analysed_until" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "insights" ADD CONSTRAINT "insights_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;