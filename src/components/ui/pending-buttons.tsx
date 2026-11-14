"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Button } from "./button";

/**
 * Submit button for plain GET/filter forms (no server action, so useFormStatus can't help):
 * shows the spinner and disables itself from the moment its form submits until the URL changes.
 */
export function FilterSubmitButton(props: ComponentProps<typeof Button>) {
  const ref = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const search = useSearchParams();
  useEffect(() => setPending(false), [search]);
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const on = () => setPending(true);
    form.addEventListener("submit", on);
    return () => form.removeEventListener("submit", on);
  }, []);
  return <Button ref={ref} type="submit" {...props} loading={pending || props.loading} />;
}

/** Button-styled link that shows a spinner after click until the next page renders (prevents repeat clicks). */
export function LinkButton({ href, children, ...props }: Omit<ComponentProps<typeof Button>, "asChild"> & { href: string }) {
  const [pending, setPending] = useState(false);
  const pathname = usePathname();
  useEffect(() => setPending(false), [pathname]);
  return (
    <Button asChild {...props} loading={pending} aria-disabled={pending || undefined}>
      <Link href={href} onClick={(e) => { if (pending) e.preventDefault(); else if (!e.metaKey && !e.ctrlKey) setPending(true); }}>{children}</Link>
    </Button>
  );
}
