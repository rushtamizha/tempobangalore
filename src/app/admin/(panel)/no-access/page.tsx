import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAdmin } from "@/modules/auth/guard";
import { ROLE_LABEL } from "@/modules/auth/permissions";

export const metadata = { title: "No access" };

export default async function NoAccess() {
  const admin = await getAdmin();
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-line bg-white p-8 text-center">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-surface text-muted ring-1 ring-line"><Lock className="size-7" aria-hidden /></span>
      <h1 className="text-xl font-semibold">This page isn&apos;t part of your role</h1>
      <p className="mt-2 text-sm text-muted">
        You&apos;re signed in as {ROLE_LABEL[admin.role]}. Ask the owner to change your role under System → Staff if you need it.
      </p>
      <Button asChild className="mt-6 rounded-xl"><Link href="/admin">Back to overview</Link></Button>
    </div>
  );
}
