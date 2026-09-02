"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutDashboard, LogOut, Settings } from "lucide-react";

import { Button } from "@/components/ui/button";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  async function signOut() {
    await createSupabaseBrowserClient()?.auth.signOut();
    router.replace("/login");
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
                className="flex h-9 items-center gap-2 rounded-lg bg-secondary px-3 text-sm font-semibold"
                href="/dashboard"
              >
                <LayoutDashboard className="size-4" /> 게임 운영
              </Link>
              <span className="hidden h-9 items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground md:flex">
                <Settings className="size-4" /> 펍 설정
              </span>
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
