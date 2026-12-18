"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/misc";
import { deleteSitePage, restoreSitePage } from "@/modules/admin/site-page-actions";
import { useCrmAction } from "./crm/use-crm-form";
import { ResourceRows, type ResourceHeader, type ResourceRow } from "./resource-rows";

/** A page to remove or delete: a built-in page leaves the website and can be put back, an added one is deleted. */
export interface PageTarget { slug: string; name: string; builtIn: boolean }

/** The booking form asks people to agree to these pages (src/components/booking/review-form.tsx). */
const AGREED_IN_BOOKING = ["terms", "cancellation-policy"];

/** Remove or Delete, then Keep or go ahead. A sheet on phones, a pop-up on wider screens. */
export function RemovePageDialog({ page, onClose, doneHref }: { page: PageTarget | null; onClose: () => void; doneHref?: string }) {
  const act = useCrmAction();
  const close = () => { act.setMsg(null); onClose(); };
  const go = (p: PageTarget) => act.run(
    () => deleteSitePage(p.slug),
    p.builtIn ? `${p.name} is off the website` : `Deleted ${p.name}`,
    () => { close(); if (doneHref) act.router.replace(doneHref); else act.router.refresh(); },
  );
  return (
    <Dialog open={page !== null} onOpenChange={(o) => { if (!o) close(); }}>
      {page && (
        <DialogContent side="bottom" className="dialog-anim sm:max-w-md"
          title={page.builtIn ? `Remove ${page.name} from the website?` : `Delete ${page.name}?`}
          description={page.builtIn
            ? "It leaves the menus and the footer, and its address shows Page not found. Its text is kept, and Put back on the list of pages brings it back as it is now."
            : "The page and its text are deleted, and its address shows Page not found. It can't be undone."}>
          <div className="space-y-4">
            {page.builtIn && AGREED_IN_BOOKING.includes(page.slug) && (
              <Alert tone="warn">The booking form asks people to agree to this page. Its link there would open Page not found.</Alert>
            )}
            {act.msg && !act.msg.ok && <Alert tone="error">{act.msg.text}</Alert>}
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <DialogClose asChild><Button variant="ghost">Keep the page</Button></DialogClose>
              <Button variant="danger" loading={act.pending} onClick={() => go(page)}>{page.builtIn ? "Remove page" : "Delete page"}</Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

/** Remove or Delete in the page editor's header. */
export function RemovePageButton({ page }: { page: PageTarget }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger-ghost" size="sm" className="h-10" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden /> {page.builtIn ? "Remove" : "Delete"}
      </Button>
      <RemovePageDialog page={open ? page : null} onClose={() => setOpen(false)} doneHref="/admin/pages" />
    </>
  );
}

/** Puts a removed page back on the website, as it was when it was removed. */
export function PutBackButton({ slug, name }: { slug: string; name: string }) {
  const act = useCrmAction();
  return (
    <span className="flex flex-col items-start gap-1">
      <Button type="button" variant="outline" size="sm" className="h-10 bg-white" loading={act.pending}
        onClick={() => act.run(() => restoreSitePage(slug), `${name} is back on the website`)}>
        <RotateCcw aria-hidden /> Put back
      </Button>
      {act.msg && !act.msg.ok && <span className="text-xs font-medium text-red-600" role="alert">{act.msg.text}</span>}
    </span>
  );
}

/** The list of pages, with Remove or Delete in each row's ⋯ menu. */
export function SitePagesTable({ rows, pages, headers, empty }: { rows: ResourceRow[]; pages: PageTarget[]; headers: ResourceHeader[]; empty: ReactNode }) {
  const [removing, setRemoving] = useState<PageTarget | null>(null);
  const withRemove = rows.map((r): ResourceRow => {
    const page = pages.find((p) => p.slug === r.id);
    if (!page) return r;
    return {
      ...r,
      menu: [...(r.menu ?? []), { label: page.builtIn ? "Remove from website" : "Delete page", tone: "danger", icon: <Trash2 />, onSelect: () => setRemoving(page) }],
    };
  });
  return (
    <>
      <ResourceRows rows={withRemove} singular="Page" avatars={false} headers={headers} empty={empty} />
      <RemovePageDialog page={removing} onClose={() => setRemoving(null)} />
    </>
  );
}
