"use client";

import * as T from "@radix-ui/react-tabs";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Tabbed record page (booking screen). Every tab stays mounted, so unsaved edits in one tab survive switching
 * to another. The active tab is kept in ?tab= so links and reloads land on the same tab.
 */

interface RecordState {
  tab: string;
  setTab: (tab: string) => void;
  flags: Record<string, boolean>;
  setFlag: (tab: string, on: boolean) => void;
}
const Ctx = createContext<RecordState | null>(null);

export function RecordProvider({ tabs, initialTab, children }: { tabs: string[]; initialTab?: string; children: ReactNode }) {
  const [tab, setTabState] = useState(() => (initialTab && tabs.includes(initialTab) ? initialTab : tabs[0]!));
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const setFlag = useCallback((t: string, on: boolean) => setFlags((f) => (Boolean(f[t]) === on ? f : { ...f, [t]: on })), []);
  const setTab = useCallback((t: string) => {
    setTabState(t);
    const url = new URL(window.location.href);
    if (t === tabs[0]) url.searchParams.delete("tab");
    else url.searchParams.set("tab", t);
    window.history.replaceState(window.history.state, "", url);
  }, [tabs]);
  const value = useMemo(() => ({ tab, setTab, flags, setFlag }), [tab, setTab, flags, setFlag]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Mark a tab, e.g. "details" while its form has unsaved changes. Does nothing outside a RecordProvider. */
export function useTabFlag(tab: string, on: boolean) {
  const ctx = useContext(Ctx);
  const setFlag = ctx?.setFlag;
  useEffect(() => { setFlag?.(tab, on); }, [setFlag, tab, on]);
}

export function useRecordTabs() {
  return useContext(Ctx);
}

export interface RecordTab { id: string; label: string; count?: number; content: ReactNode }

export function RecordTabs({ tabs, label }: { tabs: RecordTab[]; label: string }) {
  const ctx = useContext(Ctx);
  const [local, setLocal] = useState(tabs[0]!.id);
  const value = ctx?.tab ?? local;
  const onChange = ctx?.setTab ?? setLocal;
  return (
    <T.Root value={value} onValueChange={onChange} className="min-w-0">
      <div className="relative -mx-3 sm:mx-0">
        <T.List aria-label={label} className="flex gap-1 overflow-x-auto border-b border-line/80 px-3 [scrollbar-width:none] sm:px-0 [&::-webkit-scrollbar]:hidden">
          {tabs.map((t) => (
            <T.Trigger
              key={t.id}
              value={t.id}
              className={cn(
                "relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-t-lg px-3 text-sm font-medium text-muted outline-none transition-colors hover:text-ink focus-visible:bg-brand-50",
                "after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-transparent data-[state=active]:text-ink data-[state=active]:after:bg-brand-500",
              )}
            >
              {t.label}
              {t.count !== undefined && t.count > 0 && (
                <span className="rounded-full bg-surface px-1.5 py-px text-[11px] font-medium text-muted tabular-nums ring-1 ring-line">{t.count}</span>
              )}
              {ctx?.flags[t.id] && <span className="size-2 rounded-full bg-amber-500" title="Unsaved changes" aria-label="Unsaved changes" />}
            </T.Trigger>
          ))}
        </T.List>
      </div>
      {tabs.map((t) => (
        <T.Content key={t.id} value={t.id} forceMount className="pt-4 outline-none data-[state=inactive]:hidden sm:pt-6">
          {t.content}
        </T.Content>
      ))}
    </T.Root>
  );
}

/** Button that switches to another tab of the record (used in hints such as "Open Documents"). */
export function TabLink({ tab, children, className }: { tab: string; children: ReactNode; className?: string }) {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  return (
    <button type="button" onClick={() => { ctx.setTab(tab); window.scrollTo({ top: 0, behavior: "smooth" }); }}
      className={cn("font-semibold text-brand-600 hover:text-brand-700", className)}>
      {children}
    </button>
  );
}
