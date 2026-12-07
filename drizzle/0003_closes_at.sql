ALTER TABLE "events" ALTER COLUMN "accent" SET DEFAULT '#1f3b2d';--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "closes_at" timestamp with time zone;