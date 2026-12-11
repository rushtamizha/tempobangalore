"use client";

import { useCallback, useRef, useState } from "react";
import { CategoryCard } from "@/components/fleet/category-card";
import type { CategoryCardData } from "@/modules/content/category-cards";
import { CategoryCarousel } from "./category-carousel";

/**
 * The home page's row of vehicle types. The page brings the first few cards; the rest come from
 * /api/fleet/categories a batch at a time as the row nears its end (see CategoryCarousel).
 */
export function FleetRow({ initial, total, batch }: { initial: CategoryCardData[]; total: number; batch: number }) {
  const [cards, setCards] = useState(initial);
  const [count, setCount] = useState(Math.max(total, initial.length));
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");
  const busy = useRef(false);
  const have = useRef(initial);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState("loading");
    try {
      const res = await fetch(`/api/fleet/categories?from=${have.current.length}&limit=${batch}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { cards: CategoryCardData[]; total: number };
      // A category added or removed since the page was built can shift the list: skip cards already in the row, and
      // stop once a batch brings nothing new.
      const seen = new Set(have.current.map((c) => c.id));
      const fresh = data.cards.filter((c) => !seen.has(c.id));
      const next = [...have.current, ...fresh];
      have.current = next;
      setCards(next);
      setCount(fresh.length ? Math.max(data.total, next.length) : next.length);
      setState("idle");
    } catch {
      setState("failed");
    } finally {
      busy.current = false;
    }
  }, [batch]);

  return (
    <CategoryCarousel label="Vehicle types" total={count}
      more={cards.length < count ? { load, loading: state === "loading", failed: state === "failed" } : undefined}>
      {cards.map((c) => (
        <CategoryCard key={c.id} card={c} className="h-full" imageSizes="(min-width: 1280px) 400px, (min-width: 768px) 50vw, 86vw" />
      ))}
    </CategoryCarousel>
  );
}
