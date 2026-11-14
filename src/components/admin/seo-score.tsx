"use client";

import { Check, CircleAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { SEO_TARGET, scoreTone, type SeoResult } from "@/modules/cms/seo-score";
import { Panel } from "./ui";

const RING = { green: "text-emerald-500", amber: "text-amber-500", red: "text-red-500" };
const TEXT = { green: "text-emerald-700", amber: "text-amber-700", red: "text-red-600" };
const PILL = { green: "bg-emerald-50 text-emerald-700 ring-emerald-200", amber: "bg-amber-50 text-amber-800 ring-amber-200", red: "bg-red-50 text-red-700 ring-red-200" };

function Ring({ score, size = 64 }: { score: number; size?: number }) {
  const { tone } = scoreTone(score);
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-line" />
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" strokeLinecap="round" stroke="currentColor"
          strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} className={cn("transition-[stroke-dashoffset] duration-500", RING[tone])} />
      </svg>
      <span className="font-display text-lg font-bold text-ink tabular-nums">{score}</span>
    </span>
  );
}

/** Live score with what to fix next. Passed checks fold away so the list stays short. */
export function SeoScorePanel({ result }: { result: SeoResult }) {
  const { tone, label } = scoreTone(result.score);
  const todo = result.checks.filter((c) => !c.ok).sort((a, b) => b.max - b.points - (a.max - a.points));
  const done = result.checks.filter((c) => c.ok);
  return (
    <Panel bodyClassName="space-y-4">
      <div id="seo-score" className="flex scroll-mt-24 items-center gap-4">
        <Ring score={result.score} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink sm:text-[15px]">SEO score</p>
          <p className={cn("text-sm font-medium", TEXT[tone])}>{label}</p>
          <p className="text-xs text-muted">{result.score >= SEO_TARGET ? "Ready for Google." : `Aim for ${SEO_TARGET} or more before publishing.`}</p>
        </div>
      </div>
      {todo.length > 0 && (
        <ul className="space-y-2.5" aria-label="To improve">
          {todo.map((c) => (
            <li key={c.id} className="flex gap-2.5 text-sm">
              <CircleAlert className={cn("mt-0.5 size-4 shrink-0", c.points ? "text-amber-500" : "text-red-500")} aria-hidden />
              <span className="min-w-0">
                <span className="block font-medium text-ink">{c.label} <span className="font-normal text-muted tabular-nums">+{c.max - c.points}</span></span>
                <span className="block text-xs leading-relaxed text-muted">{c.tip}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <details className="group text-sm">
          <summary className="cursor-pointer list-none text-xs font-semibold text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
            {done.length} of {result.checks.length} checks passed <span className="group-open:hidden">· show</span><span className="hidden group-open:inline">· hide</span>
          </summary>
          <ul className="mt-2 space-y-1.5">
            {done.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-xs text-ink/80"><Check className="size-3.5 shrink-0 text-emerald-600" aria-hidden />{c.label}</li>
            ))}
          </ul>
        </details>
      )}
    </Panel>
  );
}

/** Compact score for the save bar; jumps to the full panel. */
export function SeoScorePill({ score }: { score: number }) {
  const { tone } = scoreTone(score);
  return (
    <a href="#seo-score" className={cn("inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold tabular-nums ring-1", PILL[tone])}
      aria-label={`SEO score ${score} out of 100. Show what to improve`}>
      SEO {score}
    </a>
  );
}

/** Shown when publishing below the target: fix first, or publish anyway. */
export function PublishGate({ open, onOpenChange, result, onPublish, live }: {
  open: boolean; onOpenChange: (o: boolean) => void; result: SeoResult; onPublish: () => void; live: boolean;
}) {
  const todo = result.checks.filter((c) => !c.ok).sort((a, b) => b.max - b.points - (a.max - a.points)).slice(0, 5);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent side="bottom" title={`SEO score is ${result.score}`} description={`Pages that score ${SEO_TARGET} or more do better in Google. These give the most points:`}>
          <ul className="space-y-2.5">
            {todo.map((c) => (
              <li key={c.id} className="flex gap-2.5 text-sm">
                <X className="mt-0.5 size-4 shrink-0 text-red-500" aria-hidden />
                <span className="min-w-0"><span className="font-medium text-ink">{c.label}.</span> <span className="text-muted">{c.tip}</span></span>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid grid-cols-1 gap-2 sm:flex sm:justify-end">
            <Button type="button" variant="outline" onClick={() => { onOpenChange(false); onPublish(); }}>{live ? "Save anyway" : "Publish anyway"}</Button>
            {/* Scroll once the sheet has closed: it locks page scrolling while it animates out. */}
            <Button type="button" onClick={() => { onOpenChange(false); setTimeout(() => document.getElementById("seo-score")?.scrollIntoView({ behavior: "smooth", block: "center" }), 350); }}>
              Fix them first
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
