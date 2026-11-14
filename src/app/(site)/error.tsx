"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";

// Site-wide error boundary: the header and footer stay, and visitors get a way forward instead of a blank crash page.
export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="container-x py-24 text-center">
      <p className="eyebrow">Something went wrong</p>
      <h1 className="mt-2 text-4xl font-bold">This page didn&apos;t load</h1>
      <p className="mt-3 text-muted">Please try again. If it keeps happening, call or message us and we&apos;ll help you book.</p>
      {error.digest && <p className="mt-3 font-mono text-xs text-muted">Reference: {error.digest}</p>}
      <div className="mt-8 flex justify-center gap-3">
        <Button onClick={reset}>Try again</Button>
        <Button asChild variant="outline"><Link href="/contact">Contact us</Link></Button>
      </div>
    </div>
  );
}
