DROP TABLE "display_sessions" CASCADE;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "reservation_chip_value" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "reservation_chip_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "rebuy_chip_value" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "entry_chip_value" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
DROP TYPE "public"."display_status";