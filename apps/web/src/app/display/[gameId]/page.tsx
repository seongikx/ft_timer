import { LiveDisplay } from "@/components/games/live-display";

export default async function DisplayPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  return <LiveDisplay gameId={gameId} />;
}
