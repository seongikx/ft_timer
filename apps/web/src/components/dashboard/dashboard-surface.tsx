"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAtom } from "jotai";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarClock,
  CircleAlert,
  Layers3,
  LoaderCircle,
  MonitorUp,
  Plus,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import type {
  BlindLevelInput,
  BlindStructure,
  CreateBlindStructureInput,
  CreateGameInput,
  GameSnapshot,
  GameSummary,
  OrganizationSummary,
} from "@ft-timer/contracts";

import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";
import { selectedOrganizationIdAtom } from "@/lib/state";
import { cn } from "@/lib/utils";

const tournamentPreset: BlindLevelInput[] = [
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 100,
    bigBlind: 200,
    ante: 200,
    label: null,
  },
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 200,
    bigBlind: 300,
    ante: 300,
    label: null,
  },
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 200,
    bigBlind: 400,
    ante: 400,
    label: null,
  },
  {
    type: "BREAK",
    durationSeconds: 600,
    smallBlind: null,
    bigBlind: null,
    ante: null,
    label: "첫 번째 브레이크",
  },
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 300,
    bigBlind: 600,
    ante: 600,
    label: null,
  },
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 400,
    bigBlind: 800,
    ante: 800,
    label: null,
  },
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 500,
    bigBlind: 1_000,
    ante: 1_000,
    label: null,
  },
  {
    type: "BREAK",
    durationSeconds: 600,
    smallBlind: null,
    bigBlind: null,
    ante: null,
    label: "두 번째 브레이크",
  },
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 1_000,
    bigBlind: 2_000,
    ante: 2_000,
    label: null,
  },
  {
    type: "BLIND",
    durationSeconds: 900,
    smallBlind: 2_000,
    bigBlind: 4_000,
    ante: 4_000,
    label: null,
  },
];

export function DashboardSurface() {
  const [selectedId, setSelectedId] = useAtom(selectedOrganizationIdAtom);
  const organizations = useQuery({
    queryKey: ["organizations"],
    queryFn: () => apiFetch<OrganizationSummary[]>("/organizations"),
  });

  useEffect(() => {
    if (
      organizations.data?.length &&
      !organizations.data.some((organization) => organization.id === selectedId)
    ) {
      setSelectedId(organizations.data[0]?.id ?? null);
    }
  }, [organizations.data, selectedId, setSelectedId]);

  if (organizations.isPending) return <DashboardSkeleton />;
  if (organizations.isError) {
    return (
      <main className="mx-auto max-w-7xl px-5 py-10 lg:px-8">
        <Card className="border-destructive/20 bg-destructive/[0.03]">
          <CardContent className="flex items-start gap-3 py-6">
            <CircleAlert className="mt-0.5 size-5 text-destructive" />
            <div>
              <p className="font-bold">API에 연결할 수 없습니다.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                로컬 PostgreSQL과 API 서버가 실행 중인지 확인해 주세요.
              </p>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }
  if (!organizations.data.length) return <OrganizationOnboarding />;

  const selected =
    organizations.data.find((organization) => organization.id === selectedId) ??
    organizations.data[0];
  if (!selected) return null;

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 lg:px-8 lg:py-10">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold text-primary-foreground/60">
            TOURNAMENT DESK
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-[-0.04em]">
            오늘의 게임 운영
          </h1>
        </div>
        <Select
          onValueChange={(value) => setSelectedId(value as string)}
          value={selected.id}
        >
          <SelectTrigger className="h-10 w-full bg-white sm:w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {organizations.data.map((organization) => (
              <SelectItem key={organization.id} value={organization.id}>
                {organization.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <OrganizationDashboard organization={selected} />
    </main>
  );
}

function OrganizationOnboarding() {
  const queryClient = useQueryClient();
  const [, setSelectedId] = useAtom(selectedOrganizationIdAtom);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const create = useMutation({
    mutationFn: (input: { name: string; slug: string; timezone: string }) =>
      apiFetch<OrganizationSummary>("/organizations", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: (organization) => {
      setSelectedId(organization.id);
      void queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("펍이 만들어졌습니다.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <main className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-5xl place-items-center px-5 py-12">
      <Card className="w-full max-w-xl border-0 shadow-xl shadow-black/[0.06]">
        <CardHeader>
          <p className="mb-2 text-xs font-black tracking-[0.18em] text-primary-foreground/60">
            FIRST SETUP
          </p>
          <CardTitle className="text-3xl font-black tracking-[-0.04em]">
            운영할 홀덤펍을 등록하세요
          </CardTitle>
          <CardDescription>
            이 펍 아래에 직원, 게임과 TV 화면이 연결됩니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate({ name, slug, timezone: "Asia/Seoul" });
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="pub-name">펍 이름</Label>
              <Input
                id="pub-name"
                onChange={(event) => setName(event.target.value)}
                placeholder="서면 FT 홀덤"
                required
                value={name}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pub-slug">펍 주소</Label>
              <div className="flex items-center rounded-lg border bg-background pl-3 focus-within:ring-3 focus-within:ring-ring/30">
                <span className="text-sm text-muted-foreground">
                  ftblind.kr/
                </span>
                <Input
                  className="border-0 shadow-none focus-visible:ring-0"
                  id="pub-slug"
                  onChange={(event) =>
                    setSlug(event.target.value.toLowerCase())
                  }
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  placeholder="seomyeon-ft"
                  required
                  value={slug}
                />
              </div>
            </div>
            <Button
              className="h-11 w-full font-bold"
              disabled={create.isPending}
              type="submit"
            >
              {create.isPending ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <ArrowRight />
              )}
              펍 등록하고 계속
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

function OrganizationDashboard({
  organization,
}: {
  organization: OrganizationSummary;
}) {
  const queryClient = useQueryClient();
  const [showGameForm, setShowGameForm] = useState(false);
  const structures = useQuery({
    queryKey: ["blind-structures", organization.id],
    queryFn: () =>
      apiFetch<BlindStructure[]>(
        `/blind-structures?organizationId=${organization.id}`,
      ),
  });
  const games = useQuery({
    queryKey: ["games", organization.id],
    queryFn: () =>
      apiFetch<GameSummary[]>(`/games?organizationId=${organization.id}`),
  });
  const createPreset = useMutation({
    mutationFn: () => {
      const input: CreateBlindStructureInput = {
        organizationId: organization.id,
        name: "15분 스탠다드",
        startingStack: 20_000,
        levels: tournamentPreset,
      };
      return apiFetch<BlindStructure>("/blind-structures", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["blind-structures", organization.id],
      });
      toast.success("기본 블라인드 구조를 만들었습니다.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const runningGames =
    games.data?.filter(
      (game) => game.status === "RUNNING" || game.status === "PAUSED",
    ) ?? [];
  const totalPlayers = runningGames.reduce(
    (sum, game) => sum + game.playersRemaining,
    0,
  );

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={CalendarClock}
          label="운영 중인 게임"
          value={`${runningGames.length}개`}
        />
        <StatCard
          icon={UsersRound}
          label="남은 플레이어"
          value={`${totalPlayers}명`}
        />
        <StatCard icon={MonitorUp} label="실시간 화면" value="페어링 준비" />
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.45fr_0.75fr]">
        <Card className="border-0 shadow-sm">
          <CardHeader className="flex-row items-center justify-between gap-4">
            <div>
              <CardTitle>게임</CardTitle>
              <CardDescription>
                진행 중이거나 준비 중인 토너먼트입니다.
              </CardDescription>
            </div>
            <Button
              disabled={!structures.data?.length}
              onClick={() => setShowGameForm((value) => !value)}
            >
              <Plus /> 새 게임
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {showGameForm && structures.data?.length ? (
              <CreateGameForm
                organizationId={organization.id}
                structures={structures.data}
                onCreated={() => {
                  setShowGameForm(false);
                  void queryClient.invalidateQueries({
                    queryKey: ["games", organization.id],
                  });
                }}
              />
            ) : null}
            {games.isPending ? (
              <Skeleton className="h-24 w-full" />
            ) : games.data?.length ? (
              games.data.map((game) => <GameRow game={game} key={game.id} />)
            ) : (
              <EmptyState
                description={
                  structures.data?.length
                    ? "첫 게임을 만들어 타이머를 시작하세요."
                    : "먼저 오른쪽에서 블라인드 구조를 만들어 주세요."
                }
                title="아직 게임이 없습니다"
              />
            )}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm">
          <CardHeader>
            <CardTitle>블라인드 구조</CardTitle>
            <CardDescription>
              게임에서 사용할 레벨과 브레이크입니다.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {structures.isPending ? (
              <Skeleton className="h-28 w-full" />
            ) : structures.data?.length ? (
              <div className="space-y-3">
                {structures.data.map((structure) => (
                  <div
                    className="rounded-xl border bg-secondary/35 p-4"
                    key={structure.id}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold">{structure.name}</p>
                      <Badge variant="secondary">
                        {structure.levels.length} 레벨
                      </Badge>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      시작 스택{" "}
                      {structure.startingStack.toLocaleString("ko-KR")}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed p-5 text-center">
                <Layers3 className="mx-auto size-7 text-muted-foreground" />
                <p className="mt-3 text-sm font-bold">추천 구조로 바로 시작</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  15분 레벨과 10분 브레이크가 포함됩니다.
                </p>
                <Button
                  className="mt-4 w-full"
                  disabled={createPreset.isPending}
                  onClick={() => createPreset.mutate()}
                  variant="outline"
                >
                  {createPreset.isPending && (
                    <LoaderCircle className="animate-spin" />
                  )}{" "}
                  기본 구조 만들기
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function CreateGameForm({
  organizationId,
  structures,
  onCreated,
}: {
  organizationId: string;
  structures: BlindStructure[];
  onCreated: () => void;
}) {
  const [name, setName] = useState("오늘의 메인 이벤트");
  const [players, setPlayers] = useState(20);
  const [structureId, setStructureId] = useState(structures[0]?.id ?? "");
  const create = useMutation({
    mutationFn: () => {
      const input: CreateGameInput = {
        organizationId,
        blindStructureId: structureId,
        name,
        initialPlayers: players,
        scheduledAt: null,
      };
      return apiFetch<GameSnapshot>("/games", {
        method: "POST",
        body: JSON.stringify(input),
      });
    },
    onSuccess: () => {
      toast.success("게임을 만들었습니다.");
      onCreated();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <form
      className="mb-5 grid gap-4 rounded-2xl border bg-secondary/30 p-4 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate();
      }}
    >
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="game-name">게임 이름</Label>
        <Input
          id="game-name"
          onChange={(event) => setName(event.target.value)}
          required
          value={name}
        />
      </div>
      <div className="space-y-2">
        <Label>블라인드 구조</Label>
        <Select
          onValueChange={(value) => setStructureId(value as string)}
          value={structureId}
        >
          <SelectTrigger className="w-full bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {structures.map((structure) => (
              <SelectItem key={structure.id} value={structure.id}>
                {structure.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="players">시작 인원</Label>
        <Input
          id="players"
          min={2}
          onChange={(event) => setPlayers(event.target.valueAsNumber)}
          required
          type="number"
          value={players}
        />
      </div>
      <Button
        className="sm:col-span-2"
        disabled={create.isPending}
        type="submit"
      >
        {create.isPending && <LoaderCircle className="animate-spin" />}게임
        만들기
      </Button>
    </form>
  );
}

function GameRow({ game }: { game: GameSummary }) {
  const statusLabel = {
    DRAFT: "준비",
    RUNNING: "진행 중",
    PAUSED: "일시정지",
    FINISHED: "종료",
    CANCELED: "취소",
  }[game.status];
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border p-4 transition hover:border-primary/40 hover:bg-primary/[0.025]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate font-bold">{game.name}</p>
          <Badge variant={game.status === "RUNNING" ? "default" : "secondary"}>
            {statusLabel}
          </Badge>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          남은 인원 {game.playersRemaining}명 · 엔트리 {game.entries}
        </p>
      </div>
      <Link
        className={cn(buttonVariants({ variant: "outline" }), "shrink-0")}
        href={`/dashboard/games/${game.id}`}
      >
        운영 <ArrowRight />
      </Link>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof CalendarClock;
  label: string;
  value: string;
}) {
  return (
    <Card className="border-0 shadow-sm">
      <CardContent className="flex items-center gap-4 py-5">
        <span className="grid size-11 place-items-center rounded-xl bg-primary/15">
          <Icon className="size-5 text-primary-foreground" />
        </span>
        <div>
          <p className="text-xs font-semibold text-muted-foreground">{label}</p>
          <p className="mt-1 text-xl font-black">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed py-10 text-center">
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-5 py-10 lg:px-8">
      <Skeleton className="h-12 w-72" />
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton className="h-24" key={index} />
        ))}
      </div>
      <Skeleton className="h-96 w-full" />
    </main>
  );
}
