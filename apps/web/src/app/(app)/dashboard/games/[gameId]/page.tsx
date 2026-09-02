import { GameController } from "@/components/games/game-controller";

export default async function GameControllerPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  return <GameController gameId={gameId} />;
}
