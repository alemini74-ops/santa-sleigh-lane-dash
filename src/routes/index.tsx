import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Natale Express — Gioco arcade natalizio" },
      { name: "description", content: "Guida la slitta di Babbo Natale nel villaggio innevato: raccogli regali e stelle, evita pupazzi e alberi." },
      { property: "og:title", content: "Natale Express — Gioco arcade natalizio" },
      { property: "og:description", content: "Raccogli regali e stelle con la slitta di Babbo Natale. Gioca dal tuo smartphone!" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let game: { destroy: (b: boolean) => void } | null = null;
    let dead = false;
    (async () => {
      try { await Promise.race([document.fonts.load('40px "Luckiest Guy"').then(() => document.fonts.load('600 30px "Fredoka"')), new Promise((r) => setTimeout(r, 2500))]); } catch { /* fonts optional */ }
      const { createGame } = await import("@/game/natale");
      if (!dead && ref.current) game = createGame(ref.current);
    })();
    return () => { dead = true; game?.destroy(true); };
  }, []);
  return <div ref={ref} className="game-root" />;
}
