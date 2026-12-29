CREATE TABLE "settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"clinic" jsonb DEFAULT '{}'::jsonb NOT NULL
);
