"use client";

import { DatabaseZap, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

// Admin-wide error boundary: keeps the sidebar/top bar and explains the failure instead of a blank crash page.
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-line/80 bg-white p-8 text-center shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-100"><DatabaseZap className="size-7" aria-hidden /></span>
      <h1 className="text-xl font-bold">This page couldn&apos;t load its data</h1>
      <p className="mt-2 text-sm text-muted">
        The database didn&apos;t respond. Check that the Supabase URL, anon key and service-role key in <code>.env</code> are your real project&apos;s keys, then restart the server.
      </p>
      {error.digest && <p className="mt-3 font-mono text-xs text-muted">Reference: {error.digest}</p>}
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={reset} className="rounded-xl"><RotateCcw aria-hidden /> Try again</Button>
        <Button asChild variant="outline" className="rounded-xl"><Link href="/admin">Back to overview</Link></Button>
      </div>
    </div>
  );
}
