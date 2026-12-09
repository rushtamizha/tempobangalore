"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";

/*
 * One confirm pop-up for the whole admin, in place of the browser's grey confirm box: the same pop-up as
 * Delete payment on a booking (a sheet on phones). Usage: `if (!(await confirm({ title, … }))) return;`.
 */

export type ConfirmRequest = {
  title: string;
  description?: string;
  /** Text of the button that goes ahead, e.g. "Delete post". */
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red button, for deletes and other changes that can't be undone. */
  danger?: boolean;
};
type Confirm = (request: ConfirmRequest) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const confirm = useCallback<Confirm>((r) => {
    resolver.current?.(false);
    setRequest(r);
    return new Promise<boolean>((resolve) => { resolver.current = resolve; });
  }, []);
  const answer = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setRequest(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog open={request !== null} onOpenChange={(o) => { if (!o) answer(false); }}>
        {request && (
          <DialogContent side="bottom" title={request.title} description={request.description}>
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={() => answer(false)}>{request.cancelLabel ?? "Keep it"}</Button>
              <Button variant={request.danger ? "danger" : undefined} onClick={() => answer(true)}>{request.confirmLabel ?? "Go ahead"}</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </ConfirmContext.Provider>
  );
}

/** The admin's confirm pop-up. Outside the admin shell it falls back to the browser's box so nothing runs unasked. */
export function useConfirm(): Confirm {
  const ctx = useContext(ConfirmContext);
  return ctx ?? (async (r) => window.confirm(r.description ? `${r.title}\n\n${r.description}` : r.title));
}
