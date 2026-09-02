import Link from "next/link";
import { ArrowRight, MonitorUp, Radio, UsersRound } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const summary = [
  { label: "남은 플레이어", value: "36 / 54", icon: UsersRound },
  { label: "엔트리 · 리바이", value: "54 · 12", icon: Radio },
  { label: "연결된 화면", value: "4대 정상", icon: MonitorUp },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#080b0a] text-white">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 lg:px-8">
        <Link className="flex items-center gap-3" href="/">
          <span className="grid size-9 place-items-center rounded-xl bg-primary font-mono text-sm font-black text-primary-foreground">
            FT
          </span>
          <span className="text-sm font-bold tracking-[0.24em]">BLIND</span>
        </Link>
        <nav className="flex items-center gap-2">
          <Link
            className={cn(buttonVariants({ variant: "ghost" }), "text-white")}
            href="/login"
          >
            로그인
          </Link>
          <Link
            className={cn(buttonVariants(), "h-10 rounded-xl px-4 font-bold")}
            href="/dashboard"
          >
            펍 시작하기 <ArrowRight />
          </Link>
        </nav>
      </header>

      <section className="relative mx-auto grid max-w-7xl gap-10 px-5 pb-20 pt-10 lg:grid-cols-[0.72fr_1.28fr] lg:items-center lg:px-8 lg:pb-28 lg:pt-16">
        <div className="relative z-10">
          <p className="mb-5 flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-primary">
            <span className="size-2 animate-pulse rounded-full bg-primary" />
            LIVE TOURNAMENT CONTROL
          </p>
          <h1 className="text-balance text-5xl font-black leading-[1.03] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
            모든 테이블의
            <br />
            시간을 하나로.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-white/58 sm:text-lg">
            블라인드, 브레이크, 엔트리와 칩 애버리지를 한 화면에서 운영하고 펍
            안의 TV와 태블릿에 즉시 동기화하세요.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              className={cn(
                buttonVariants(),
                "h-12 rounded-xl px-5 text-base font-bold",
              )}
              href="/dashboard"
            >
              첫 게임 만들기 <ArrowRight />
            </Link>
            <Link
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-12 rounded-xl border-white/12 bg-white/[0.04] px-5 text-base text-white hover:bg-white/[0.08]",
              )}
              href="/display/demo"
            >
              TV 화면 미리보기
            </Link>
          </div>
        </div>

        <div className="relative">
          <div className="absolute -inset-20 bg-[radial-gradient(circle,rgba(79,255,163,0.14),transparent_62%)] blur-2xl" />
          <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#101512] shadow-2xl shadow-black/60">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4 sm:px-7">
              <div>
                <p className="text-xs font-bold tracking-[0.16em] text-primary">
                  MAIN EVENT · LEVEL 7
                </p>
                <p className="mt-1 text-sm text-white/45">부산 서면 FT 홀덤</p>
              </div>
              <span className="rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
                진행 중
              </span>
            </div>

            <div className="grid gap-2 px-5 py-8 text-center sm:px-7 sm:py-10">
              <p className="text-xs font-bold tracking-[0.28em] text-white/42">
                NEXT BREAK IN 02 LEVELS
              </p>
              <p className="font-mono text-[clamp(4.7rem,13vw,8.7rem)] font-black leading-none tracking-[-0.08em] tabular-nums">
                08:42
              </p>
              <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-2xl bg-black/25 px-5 py-4">
                <div>
                  <p className="text-xs font-semibold text-white/40">SMALL</p>
                  <p className="mt-1 font-mono text-2xl font-black sm:text-3xl">
                    2K
                  </p>
                </div>
                <span className="h-12 w-px bg-white/10" />
                <div>
                  <p className="text-xs font-semibold text-white/40">
                    BIG · ANTE
                  </p>
                  <p className="mt-1 font-mono text-2xl font-black sm:text-3xl">
                    4K <span className="text-primary">· 4K</span>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 border-t border-white/[0.07]">
              {summary.map(({ icon: Icon, label, value }) => (
                <div
                  className="border-r border-white/[0.07] px-3 py-4 last:border-r-0 sm:px-5"
                  key={label}
                >
                  <Icon className="mb-3 size-4 text-primary" />
                  <p className="truncate text-[10px] font-semibold text-white/38 sm:text-xs">
                    {label}
                  </p>
                  <p className="mt-1 truncate font-mono text-sm font-bold sm:text-base">
                    {value}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
