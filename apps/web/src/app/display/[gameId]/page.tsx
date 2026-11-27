import { LiveDisplay } from "@/components/games/live-display";

export default async function DisplayPage({
  params,
  searchParams,
}: {
  params: Promise<{ gameId: string }>;
  searchParams: Promise<{ background?: string | string[] }>;
}) {
  const { gameId } = await params;
  const { background } = await searchParams;
  return (
    <LiveDisplay
      backgroundImageUrl={validBackgroundUrl(
        Array.isArray(background) ? background[0] : background,
      )}
      gameId={gameId}
    />
  );
}

function validBackgroundUrl(value?: string): string | null {
  if (!value || value.length > 2_048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}
