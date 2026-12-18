ALTER TABLE "blind_levels" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "blind_structures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "game_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "games" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "blind_structures_org_idx" ON "blind_structures" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "games_org_idx" ON "games" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "games_structure_idx" ON "games" USING btree ("blind_structure_id");--> statement-breakpoint
CREATE INDEX "memberships_user_idx" ON "memberships" USING btree ("user_id");