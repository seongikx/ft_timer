"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useAtom } from "jotai";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CircleAlert } from "lucide-react";
import type { BlindStructure, OrganizationSummary } from "@ft-timer/contracts";

import { BlindStructureManager } from "@/components/blind-structures/blind-structure-manager";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

export function StructuresSurface() {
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

  const selected =
    organizations.data?.find(
      (organization) => organization.id === selectedId,
    ) ?? organizations.data?.[0];
  const structures = useQuery({
    enabled: Boolean(selected?.id),
    queryKey: ["blind-structures", selected?.id],
    queryFn: () =>
      apiFetch<BlindStructure[]>(
        `/blind-structures?organizationId=${selected?.id ?? ""}`,
      ),
  });

  if (organizations.isPending) {
    return (
      <main className="mx-auto max-w-[96rem] space-y-6 px-5 py-8 lg:px-8 lg:py-10">
        <Skeleton className="h-12 w-80" />
        <Skeleton className="h-[38rem] w-full" />
      </main>
    );
  }

  if (organizations.isError || !selected) {
    return (
      <main className="mx-auto max-w-[96rem] px-5 py-10 lg:px-8">
        <Card className="border-destructive/20 bg-destructive/[0.03]">
          <CardContent className="flex items-start gap-3 py-6">
            <CircleAlert className="mt-0.5 size-5 text-destructive" />
            <div>
              <p className="font-bold">블라인드 구조를 불러올 수 없습니다.</p>
              <Link
                className="mt-3 inline-flex text-sm underline"
                href="/dashboard"
              >
                대시보드에서 펍 설정 확인하기
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[96rem] px-5 py-8 lg:px-8 lg:py-10">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Link
            className={buttonVariants({ variant: "ghost", size: "sm" })}
            href="/dashboard"
          >
            <ArrowLeft /> 게임 운영으로
          </Link>
          <h1 className="mt-3 text-3xl font-black tracking-[-0.04em]">
            블라인드 구조 관리
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            게임 전에 사용할 구조를 만들고, 레벨 순서를 한 화면에서 편집하세요.
          </p>
        </div>
        <Select
          items={organizations.data.map((organization) => ({
            value: organization.id,
            label: organization.name,
          }))}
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

      {structures.isError && !structures.data ? (
        <Card className="border-destructive/20 bg-destructive/[0.03]">
          <CardContent className="flex items-center justify-between gap-4 py-6">
            <div className="flex items-center gap-3">
              <CircleAlert className="size-5 text-destructive" />
              <p className="font-bold">
                블라인드 구조 목록을 불러오지 못했습니다.
              </p>
            </div>
            <Button
              onClick={() => void structures.refetch()}
              size="sm"
              type="button"
              variant="outline"
            >
              다시 시도
            </Button>
          </CardContent>
        </Card>
      ) : (
        <BlindStructureManager
          key={selected.id}
          isLoading={structures.isPending}
          organizationId={selected.id}
          structures={structures.data ?? []}
        />
      )}
    </main>
  );
}
