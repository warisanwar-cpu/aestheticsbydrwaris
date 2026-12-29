CREATE TABLE "chat_reads" (
	"user_id" integer NOT NULL,
	"patient_id" integer NOT NULL,
	"message_id" integer NOT NULL,
	CONSTRAINT "chat_reads_user_id_patient_id_pk" PRIMARY KEY("user_id","patient_id")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "read_from" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "chat_reads" ADD CONSTRAINT "chat_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reads" ADD CONSTRAINT "chat_reads_patient_id_patients_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Chats that are already there do not count as new.
UPDATE "users" SET "read_from" = (SELECT coalesce(max("id"), 0) FROM "messages");
