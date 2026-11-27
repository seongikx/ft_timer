"use client";

import { useState } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Coffee,
  GripVertical,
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
import { cn } from "@/lib/utils";

type DraftLevel = BlindLevelInput & { rowId: string };
type StructureDraft = {
  name: string;
  startingStack: number;
  levels: DraftLevel[];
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
      const payload = toInput(draft);
      if (editingId === "new") {
        const input: CreateBlindStructureInput = {
          organizationId,
          ...payload,
        };
        return apiFetch<BlindStructure>("/blind-structures", {
          method: "POST",
          body: JSON.stringify(input),
        });
      }
      if (!editingId) throw new Error("수정할 구조가 없습니다.");
      return apiFetch<BlindStructure>(`/blind-structures/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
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
  const reorder = useMutation({
    mutationFn: ({
      id,
      nextDraft,
    }: {
      id: string;
      nextDraft: StructureDraft;
      previousDraft: StructureDraft;
    }) =>
      apiFetch<BlindStructure>(`/blind-structures/${id}`, {
        method: "PUT",
        body: JSON.stringify(toInput(nextDraft)),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["blind-structures", organizationId],
      });
      toast.success("변경한 순서를 저장했습니다.");
    },
    onError: (error: Error, { previousDraft }) => {
      setDraft(previousDraft);
      toast.error(error.message);
    },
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
      levels: (recommended ? recommendedLevels : [blind(100, 200, 200)]).map(
        withRowId,
      ),
    });
  };
  const beginEdit = (structure: BlindStructure) => {
    setEditingId(structure.id);
    setDraft({
      name: structure.name,
      startingStack: structure.startingStack,
      levels: structure.levels.map((level) => ({
        type: level.type,
        durationSeconds: level.durationSeconds,
        smallBlind: level.smallBlind,
        bigBlind: level.bigBlind,
        ante: level.ante,
        label: level.label,
        rowId: level.id,
      })),
    });
  };

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="gap-4 border-b sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle>블라인드 구조</CardTitle>
          <CardDescription>
            레벨과 휴식을 추가하고 드래그해서 경기 흐름을 정리하세요.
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
      <CardContent className="pt-6">
        {isLoading ? (
          <Skeleton className="h-60 w-full" />
        ) : draft ? (
          <StructureEditor
            draft={draft}
            isSaving={save.isPending || reorder.isPending}
            onCancel={() => {
              setEditingId(null);
              setDraft(null);
            }}
            onChange={setDraft}
            onReorder={(nextDraft) => {
              setDraft(nextDraft);
              if (editingId && editingId !== "new") {
                reorder.mutate({
                  id: editingId,
                  nextDraft,
                  previousDraft: draft,
                });
              }
            }}
            onSave={() => save.mutate()}
          />
        ) : structures.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {structures.map((structure) => (
              <div
                className="flex min-h-24 items-center justify-between gap-4 rounded-2xl border bg-secondary/25 p-5"
                key={structure.id}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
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
          <div className="rounded-2xl border border-dashed px-5 py-12 text-center">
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
  onReorder,
  onSave,
}: {
  draft: StructureDraft;
  isSaving: boolean;
  onCancel: () => void;
  onChange: (draft: StructureDraft) => void;
  onReorder: (draft: StructureDraft) => void;
  onSave: () => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const setLevel = (index: number, next: DraftLevel) => {
    const levels = [...draft.levels];
    levels[index] = next;
    onChange({ ...draft, levels });
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (isSaving) return;
    if (!over || active.id === over.id) return;
    const from = draft.levels.findIndex((level) => level.rowId === active.id);
    const to = draft.levels.findIndex((level) => level.rowId === over.id);
    if (from < 0 || to < 0) return;
    onReorder({ ...draft, levels: arrayMove(draft.levels, from, to) });
  };

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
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
            className="font-mono tabular-nums"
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

      <div>
        <div className="mb-2 hidden grid-cols-[2.75rem_minmax(4rem,.55fr)_minmax(7.5rem,1fr)_minmax(7.5rem,1fr)_minmax(7.5rem,1fr)_minmax(6.5rem,.75fr)_2.75rem] gap-3 px-3 text-xs font-bold text-muted-foreground md:grid">
          <span className="sr-only">이동</span>
          <span>LEVEL</span>
          <span>SB</span>
          <span>BB</span>
          <span>ANTE</span>
          <span>시간(분)</span>
          <span className="sr-only">삭제</span>
        </div>
        <DndContext
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          sensors={sensors}
        >
          <SortableContext
            items={draft.levels.map((level) => level.rowId)}
            strategy={verticalListSortingStrategy}
          >
            <div className="space-y-2">
              {draft.levels.map((level, index) => (
                <SortableLevelRow
                  canDelete={draft.levels.length > 1}
                  disabled={isSaving}
                  key={level.rowId}
                  level={level}
                  levelNumber={
                    draft.levels
                      .slice(0, index + 1)
                      .filter((item) => item.type === "BLIND").length
                  }
                  onChange={(next) => setLevel(index, next)}
                  onDelete={() =>
                    onChange({
                      ...draft,
                      levels: draft.levels.filter(
                        (item) => item.rowId !== level.rowId,
                      ),
                    })
                  }
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>

      <div className="flex flex-col justify-between gap-3 border-t pt-5 sm:flex-row">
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
                  withRowId(
                    blind(
                      previous?.bigBlind ?? 100,
                      (previous?.bigBlind ?? 100) * 2,
                      (previous?.ante ?? 100) * 2,
                    ),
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
                levels: [...draft.levels, withRowId(breakLevel("휴식", 10))],
              })
            }
            type="button"
            variant="outline"
          >
            <Coffee /> 휴식 추가
          </Button>
        </div>
        <div className="flex justify-end gap-2">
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

function SortableLevelRow({
  level,
  levelNumber,
  canDelete,
  disabled,
  onChange,
  onDelete,
}: {
  level: DraftLevel;
  levelNumber: number;
  canDelete: boolean;
  disabled: boolean;
  onChange: (level: DraftLevel) => void;
  onDelete: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: level.rowId, disabled });
  return (
    <div
      className={cn(
        "grid gap-3 rounded-2xl border bg-background p-3 transition-shadow md:grid-cols-[2.75rem_minmax(4rem,.55fr)_minmax(7.5rem,1fr)_minmax(7.5rem,1fr)_minmax(7.5rem,1fr)_minmax(6.5rem,.75fr)_2.75rem] md:items-center",
        isDragging &&
          "relative z-20 border-primary/50 opacity-70 shadow-xl ring-2 ring-primary/20",
      )}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        aria-label={`${level.type === "BREAK" ? "휴식" : `레벨 ${levelNumber}`} 순서 이동`}
        className="flex h-10 w-full cursor-grab items-center justify-center rounded-lg border border-dashed text-muted-foreground outline-none hover:border-primary/50 hover:bg-primary/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 active:cursor-grabbing md:size-10"
        disabled={disabled}
        style={{ touchAction: "none" }}
        type="button"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-5" />
        <span className="ml-2 text-xs font-bold md:hidden">
          길게 눌러 순서 이동
        </span>
      </button>
      <div className="flex min-h-10 items-center justify-between rounded-lg bg-secondary/45 px-3 md:bg-transparent md:px-0">
        <span className="text-xs font-bold text-muted-foreground md:hidden">
          구분
        </span>
        <strong className="font-mono text-sm">
          {level.type === "BREAK" ? "BREAK" : `L${levelNumber}`}
        </strong>
      </div>
      {level.type === "BLIND" ? (
        <>
          <NumberField
            label="SB"
            onChange={(smallBlind) => onChange({ ...level, smallBlind })}
            value={level.smallBlind ?? 0}
          />
          <NumberField
            label="BB"
            onChange={(bigBlind) => onChange({ ...level, bigBlind })}
            value={level.bigBlind ?? 0}
          />
          <NumberField
            label="ANTE"
            onChange={(ante) => onChange({ ...level, ante })}
            value={level.ante ?? 0}
          />
        </>
      ) : (
        <div className="space-y-1 md:col-span-3">
          <Label className="md:sr-only">휴식 이름</Label>
          <Input
            className="min-w-0"
            onChange={(event) =>
              onChange({ ...level, label: event.target.value })
            }
            placeholder="휴식 이름"
            value={level.label ?? ""}
          />
        </div>
      )}
      <NumberField
        label="시간(분)"
        min={1}
        onChange={(minutes) =>
          onChange({ ...level, durationSeconds: minutes * 60 })
        }
        value={level.durationSeconds / 60}
      />
      <Button
        aria-label="행 삭제"
        className="w-full text-destructive md:size-8"
        disabled={!canDelete}
        onClick={onDelete}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Trash2 />
        <span className="ml-2 md:hidden">삭제</span>
      </Button>
    </div>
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
    <div className="min-w-0 space-y-1">
      <Label className="md:sr-only">{label}</Label>
      <Input
        className="min-w-0 font-mono tabular-nums"
        min={min}
        onChange={(event) => onChange(event.target.valueAsNumber || 0)}
        required
        type="number"
        value={value}
      />
    </div>
  );
}

function toInput(draft: StructureDraft): UpdateBlindStructureInput {
  return {
    name: draft.name,
    startingStack: draft.startingStack,
    levels: draft.levels.map((level) => ({
      type: level.type,
      durationSeconds: level.durationSeconds,
      smallBlind: level.smallBlind,
      bigBlind: level.bigBlind,
      ante: level.ante,
      label: level.label,
    })),
  };
}

function withRowId(level: BlindLevelInput): DraftLevel {
  return { ...level, rowId: crypto.randomUUID() };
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
