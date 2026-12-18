"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isDevelopment = process.env.NEXT_PUBLIC_AUTH_MODE === "development";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setPending(true);
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setError("Supabase 환경 변수가 설정되지 않았습니다.");
      setPending(false);
      return;
    }

    const result =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: {
              emailRedirectTo: `${window.location.origin}/auth/callback`,
            },
          });
    setPending(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setNotice(
        "인증 메일을 보냈습니다. 메일의 링크를 눌러 가입을 완료해 주세요.",
      );
      return;
    }
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(circle_at_top,rgba(71,255,159,0.12),transparent_36%),#080b0a] px-5 py-12 text-white">
      <div className="w-full max-w-md">
        <Link className="mb-8 flex items-center justify-center gap-3" href="/">
          <span className="grid size-10 place-items-center rounded-xl bg-primary font-mono text-sm font-black text-primary-foreground">
            FT
          </span>
          <span className="font-bold tracking-[0.24em]">BLIND</span>
        </Link>
        <Card className="border-white/10 bg-[#111512] text-white shadow-2xl shadow-black/40">
          <CardHeader>
            <CardTitle className="text-2xl font-black">
              {mode === "login" ? "펍 관리 시작하기" : "새 계정 만들기"}
            </CardTitle>
            <CardDescription className="text-white/48">
              펍과 모든 토너먼트 화면을 한 계정에서 운영합니다.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isDevelopment ? (
              <div className="space-y-4">
                <p className="rounded-xl border border-primary/15 bg-primary/[0.06] p-4 text-sm leading-6 text-primary">
                  개발 인증 모드입니다. 로컬 Supabase 없이 기본 사장님 계정으로
                  접속합니다.
                </p>
                <Link
                  className={cn(
                    buttonVariants(),
                    "h-11 w-full rounded-xl font-bold",
                  )}
                  href="/dashboard"
                >
                  개발 계정으로 계속
                </Link>
              </div>
            ) : (
              <form className="space-y-5" onSubmit={submit}>
                <div className="space-y-2">
                  <Label htmlFor="email">이메일</Label>
                  <Input
                    autoComplete="email"
                    className="h-11 border-white/10 bg-white/[0.04]"
                    id="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="owner@example.com"
                    required
                    type="email"
                    value={email}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">비밀번호</Label>
                  <Input
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    className="h-11 border-white/10 bg-white/[0.04]"
                    id="password"
                    minLength={8}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    type="password"
                    value={password}
                  />
                </div>
                {error && (
                  <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
                    {error}
                  </p>
                )}
                {notice && (
                  <p className="rounded-lg border border-primary/25 bg-primary/10 p-3 text-sm text-primary">
                    {notice}
                  </p>
                )}
                <Button
                  className="h-11 w-full rounded-xl font-bold"
                  disabled={pending}
                  type="submit"
                >
                  {pending && <LoaderCircle className="animate-spin" />}
                  {mode === "login" ? "로그인" : "회원가입"}
                </Button>
                {mode === "signup" && (
                  <p className="text-center text-xs text-white/45">
                    회원가입 시 계정 및 펍 운영을 위해 이메일이 수집·이용됩니다.
                  </p>
                )}
              </form>
            )}
            {!isDevelopment && (
              <button
                className="mt-5 w-full text-center text-sm text-white/52 hover:text-white"
                onClick={() => {
                  setMode((current) =>
                    current === "login" ? "signup" : "login",
                  );
                  setError(null);
                  setNotice(null);
                }}
                type="button"
              >
                {mode === "login"
                  ? "처음이신가요? 회원가입"
                  : "이미 계정이 있나요? 로그인"}
              </button>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
