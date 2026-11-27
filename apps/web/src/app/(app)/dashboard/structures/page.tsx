import type { Metadata } from "next";

import { StructuresSurface } from "@/components/blind-structures/structures-surface";

export const metadata: Metadata = { title: "블라인드 구조 관리" };

export default function StructuresPage() {
  return <StructuresSurface />;
}
