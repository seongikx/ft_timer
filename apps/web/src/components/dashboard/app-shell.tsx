"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { Layers3, LayoutDashboard, LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { selectedOrganizationIdAtom } from "@/lib/state";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const setSelectedOrganizationId = useSetAtom(selectedOrganizationIdAtom);

  async function signOut() {
    await createSupabaseBrowserClient()?.auth.signOut();
    router.replace("/login");
    queryClient.clear();
    setSelectedOrganizationId(null);
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#f5f7f5] text-foreground">
      <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 lg:px-8">
          <div className="flex items-center gap-8">
            <Link className="flex items-center gap-3" href="/dashboard">
              <span className="grid size-9 place-items-center rounded-xl bg-[#101512] font-mono text-xs font-black text-primary">
                FT
              </span>
              <span className="hidden text-sm font-black tracking-[0.2em] sm:block">
                BLIND
              </span>
            </Link>
            <nav className="flex items-center gap-1">
              <Link
                className={cn(
                  "flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold",
                  pathname === "/dashboard"
                    ? "bg-secondary"
                    : "text-muted-foreground",
                )}
                href="/dashboard"
              >
                <LayoutDashboard className="size-4" /> 게임 운영
              </Link>
              <Link
                className={cn(
                  "flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold",
                  pathname.startsWith("/dashboard/structures")
                    ? "bg-secondary"
                    : "text-muted-foreground",
                )}
                href="/dashboard/structures"
              >
                <Layers3 className="size-4" />
                <span className="hidden sm:inline">블라인드 구조</span>
                <span className="sm:hidden">구조</span>
              </Link>
            </nav>
          </div>
          <Button onClick={signOut} size="sm" variant="ghost">
            <LogOut /> 로그아웃
          </Button>
        </div>
      </header>
      {children}
    </div>
  );
}
