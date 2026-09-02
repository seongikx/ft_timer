import type { Metadata } from "next";

import { DashboardSurface } from "@/components/dashboard/dashboard-surface";

export const metadata: Metadata = { title: "게임 운영" };

export default function DashboardPage() {
  return <DashboardSurface />;
}
