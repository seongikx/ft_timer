"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  Coffee,
  LoaderCircle,
  Pencil,
  Plus,
  Save,
  Trash2,
  WandSparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  BlindLevelInput,
  BlindStructure,
  CreateBlindStructureInput,
  UpdateBlindStructureInput,
} from "@ft-timer/contracts";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api";

type StructureDraft = {
  name: string;
  startingStack: number;
  levels: BlindLevelInput[];
};

const recommendedLevels: BlindLevelInput[] = [
  blind(100, 200, 200),
  blind(200, 300, 300),
  blind(200, 400, 400),
  breakLevel("첫 번째 휴식", 10),
  blind(300, 600, 600),
  blind(400, 800, 800),
  blind(500, 1_000, 1_000),
  breakLevel("두 번째 휴식", 10),
  blind(1_000, 2_000, 2_000),
  blind(2_000, 4_000, 4_000),
];

export function BlindStructureManager({
  organizationId,
  structures,
  isLoading,
}: {
  organizationId: string;
  structures: BlindStructure[];
  isLoading: boolean;
}) {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<StructureDraft | null>(null);
  const save = useMutation({
    mutationFn: async () => {
      if (!draft) throw new Error("저장할 구조가 없습니다.");
      if (editingId === "new") {
        const input: CreateBlindStructureInput = {
          organizationId,
          ...draft,
        };
        return apiFetch<BlindStructure>("/blind-structures", {
          method: "POST",
          body: JSON.stringify(input),
        });
      }
      if (!editingId) throw new Error("수정할 구조가 없습니다.");
      const input: UpdateBlindStructureInput = draft;
      return apiFetch<BlindStructure>(`/blind-structures/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(input),
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["blind-structures", organizationId],
      });
      setEditingId(null);
      setDraft(null);
      toast.success("블라인드 구조를 저장했습니다.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ deleted: true }>(`/blind-structures/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["blind-structures", organizationId],
      });
      toast.success("블라인드 구조를 삭제했습니다.");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const beginNew = (recommended: boolean) => {
    setEditingId("new");
    setDraft({
      name: recommended ? "15분 스탠다드" : "새 블라인드 구조",
      startingStack: 20_000,
      levels: recommended
        ? recommendedLevels.map((level) => ({ ...level }))
        : [blind(100, 200, 200)],
    });
  };
  const beginEdit = (structure: BlindStructure) => {
    setEditingId(structure.id);
    setDraft({
      name: structure.name,
      startingStack: structure.startingStack,
      levels: structure.levels.map(
        ({ id: _id, position: _position, ...level }) => level,
      ),
    });
  };

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>블라인드 구조</CardTitle>
          <CardDescription>
            레벨과 휴식을 직접 추가하고 순서를 관리합니다.
          </CardDescription>
        </div>
        {!draft && (
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => beginNew(true)}
              type="button"
              variant="outline"
            >
              <WandSparkles /> 추천 구조
            </Button>
            <Button onClick={() => beginNew(false)} type="button">
              <Plus /> 새 구조
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-36 w-full" />
        ) : draft ? (
          <StructureEditor
            draft={draft}
            isSaving={save.isPending}
            onCancel={() => {
              setEditingId(null);
              setDraft(null);
            }}
            onChange={setDraft}
            onSave={() => save.mutate()}
          />
        ) : structures.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {structures.map((structure) => (
              <div
                className="flex items-center justify-between gap-4 rounded-2xl border bg-secondary/25 p-4"
                key={structure.id}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-bold">{structure.name}</p>
                    <Badge variant="secondary">
                      {structure.levels.length} rows
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    참가칩 기본값{" "}
                    {structure.startingStack.toLocaleString("ko-KR")}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    aria-label={`${structure.name} 수정`}
                    onClick={() => beginEdit(structure)}
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    <Pencil />
                  </Button>
                  <Button
                    aria-label={`${structure.name} 삭제`}
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm("이 블라인드 구조를 삭제할까요?")) {
                        remove.mutate(structure.id);
                      }
                    }}
                    size="icon"
                    type="button"
                    variant="ghost"
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed px-5 py-9 text-center">
            <p className="font-bold">아직 블라인드 구조가 없습니다.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              추천 구조를 불러오거나 빈 구조부터 직접 만드세요.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function StructureEditor({
  draft,
  isSaving,
  onCancel,
  onChange,
  onSave,
}: {
  draft: StructureDraft;
  isSaving: boolean;
  onCancel: () => void;
  onChange: (draft: StructureDraft) => void;
  onSave: () => void;
}) {
  const setLevel = (index: number, next: BlindLevelInput) => {
    const levels = [...draft.levels];
    levels[index] = next;
    onChange({ ...draft, levels });
  };
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.levels.length) return;
    const levels = [...draft.levels];
    [levels[index], levels[target]] = [levels[target]!, levels[index]!];
    onChange({ ...draft, levels });
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="structure-name">구조 이름</Label>
          <Input
            id="structure-name"
            maxLength={80}
            minLength={2}
            onChange={(event) =>
              onChange({ ...draft, name: event.target.value })
            }
            required
            value={draft.name}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="starting-stack">참가칩 기본값</Label>
          <Input
            id="starting-stack"
            min={100}
            onChange={(event) =>
              onChange({
                ...draft,
                startingStack: event.target.valueAsNumber || 0,
              })
            }
            required
            type="number"
            value={draft.startingStack}
          />
        </div>
      </div>

      <div className="space-y-2">
        {draft.levels.map((level, index) => {
          const levelNumber = draft.levels
            .slice(0, index + 1)
            .filter((item) => item.type === "BLIND").length;
          return (
            <div
              className="grid items-end gap-2 rounded-2xl border bg-background p-3 lg:grid-cols-[5rem_1fr_1fr_1fr_6rem_auto]"
              key={`${level.type}-${index}`}
            >
              <div className="space-y-2">
                <Label>{level.type === "BREAK" ? "구분" : "레벨"}</Label>
                <div className="flex h-8 items-center font-mono text-sm font-black">
                  {level.type === "BREAK" ? "BREAK" : `L${levelNumber}`}
                </div>
              </div>
              {level.type === "BLIND" ? (
                <>
                  <NumberField
                    label="SB"
                    onChange={(smallBlind) =>
                      setLevel(index, { ...level, smallBlind })
                    }
                    value={level.smallBlind ?? 0}
                  />
                  <NumberField
                    label="BB"
                    onChange={(bigBlind) =>
                      setLevel(index, { ...level, bigBlind })
                    }
                    value={level.bigBlind ?? 0}
                  />
                  <NumberField
                    label="Ante"
                    onChange={(ante) => setLevel(index, { ...level, ante })}
                    value={level.ante ?? 0}
                  />
                </>
              ) : (
                <div className="space-y-2 lg:col-span-3">
                  <Label>휴식 이름</Label>
                  <Input
                    onChange={(event) =>
                      setLevel(index, { ...level, label: event.target.value })
                    }
                    value={level.label ?? ""}
                  />
                </div>
              )}
              <NumberField
                label="시간(분)"
                min={1}
                onChange={(minutes) =>
                  setLevel(index, {
                    ...level,
                    durationSeconds: minutes * 60,
                  })
                }
                value={level.durationSeconds / 60}
              />
              <div className="flex gap-1">
                <Button
                  aria-label="위로 이동"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <ChevronUp />
                </Button>
                <Button
                  aria-label="아래로 이동"
                  disabled={index === draft.levels.length - 1}
                  onClick={() => move(index, 1)}
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <ChevronDown />
                </Button>
                <Button
                  aria-label="행 삭제"
                  disabled={draft.levels.length === 1}
                  onClick={() =>
                    onChange({
                      ...draft,
                      levels: draft.levels.filter((_, row) => row !== index),
                    })
                  }
                  size="icon"
                  type="button"
                  variant="ghost"
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              const previous = [...draft.levels]
                .reverse()
                .find((level) => level.type === "BLIND");
              onChange({
                ...draft,
                levels: [
                  ...draft.levels,
                  blind(
                    previous?.bigBlind ?? 100,
                    (previous?.bigBlind ?? 100) * 2,
                    (previous?.ante ?? 100) * 2,
                  ),
                ],
              });
            }}
            type="button"
            variant="outline"
          >
            <Plus /> 레벨 추가
          </Button>
          <Button
            onClick={() =>
              onChange({
                ...draft,
                levels: [...draft.levels, breakLevel("휴식", 10)],
              })
            }
            type="button"
            variant="outline"
          >
            <Coffee /> 휴식 추가
          </Button>
        </div>
        <div className="flex gap-2">
          <Button onClick={onCancel} type="button" variant="ghost">
            <X /> 취소
          </Button>
          <Button disabled={isSaving} type="submit">
            {isSaving ? <LoaderCircle className="animate-spin" /> : <Save />}
            저장
          </Button>
        </div>
      </div>
    </form>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Input
        min={min}
        onChange={(event) => onChange(event.target.valueAsNumber || 0)}
        required
        type="number"
        value={value}
      />
    </div>
  );
}

function blind(
  smallBlind: number,
  bigBlind: number,
  ante: number,
  minutes = 15,
): BlindLevelInput {
  return {
    type: "BLIND",
    durationSeconds: minutes * 60,
    smallBlind,
    bigBlind,
    ante,
    label: null,
  };
}

function breakLevel(label: string, minutes: number): BlindLevelInput {
  return {
    type: "BREAK",
    durationSeconds: minutes * 60,
    smallBlind: null,
    bigBlind: null,
    ante: null,
    label,
  };
}
