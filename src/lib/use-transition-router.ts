import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { startNavigationProgress } from "@/components/site/navigation-progress";

/**
 * Router + transition in one, for client components that navigate in code.
 * `pending` stays true from the click until the next page (or the refreshed data) has rendered, so loading
 * buttons never go idle while the page is still on its way, and push/replace start the top progress bar.
 * Safe to call after an `await` inside `start`: each call opens a transition React keeps pending.
 */
export function useTransitionRouter() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return {
    pending,
    start,
    push: (href: string) => { startNavigationProgress(href); start(() => router.push(href)); },
    replace: (href: string) => { startNavigationProgress(href); start(() => router.replace(href)); },
    refresh: () => start(() => router.refresh()),
  };
}
