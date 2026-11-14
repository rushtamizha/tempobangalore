"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * The desktop dropdowns are pure CSS (hover / focus-within), so after a click the menu would stay open: the pointer
 * is still over it and the clicked link keeps focus. Clicking a link inside a [data-nav-dropdown] closes it until the
 * pointer leaves or focus comes back, and focus is dropped after every navigation.
 */
export function NavDropdownCloser() {
  const pathname = usePathname();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest("a");
      const root = link?.closest<HTMLElement>("[data-nav-dropdown]");
      if (!link || !root) return;
      root.setAttribute("data-closed", "");
      link.blur();
      const reopen = () => {
        root.removeAttribute("data-closed");
        root.removeEventListener("mouseleave", reopen);
        root.removeEventListener("focusin", reopen);
      };
      root.addEventListener("mouseleave", reopen);
      root.addEventListener("focusin", reopen);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  useEffect(() => {
    const el = document.activeElement as HTMLElement | null;
    if (el?.closest("[data-nav-dropdown]")) el.blur();
  }, [pathname]);

  return null;
}
