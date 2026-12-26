"use client";

import { useState, type ReactNode } from "react";
import { Minus, Plus, Target, TriangleAlert } from "lucide-react";
import type { ReplyItem } from "@/lib/concierge";
import { PLATFORMS, TRAITS, type PlatformId, type TraitId } from "@/lib/platforms";

export type PlatformItem = ReplyItem & { platform: PlatformId };

const MAX_RATING = 5;
const listFormat = new Intl.ListFormat("en-US");

const traitLabels = (ids: TraitId[]) =>
  listFormat.format(TRAITS.filter((t) => ids.includes(t.id)).map((t) => t.label.toLowerCase()));

function summarize(items: PlatformItem[], best: PlatformItem[]) {
  if (best.length === 0) return "Pick one or more. Every choice gives something up.";
  if (best.length === items.length) {
    return "These all tie on what you picked. Add another trait to separate them.";
  }
  if (best.length > 1) {
    return `It’s a tie: ${listFormat.format(best.map((i) => i.title))}. Try them before you decide.`;
  }
  const { ratings } = PLATFORMS[best[0].platform];
  const lowest = Math.min(...Object.values(ratings));
  const weakest = TRAITS.map((t) => t.id).filter((id) => ratings[id] === lowest);
  return `Closest match: ${best[0].title}. Its lowest ratings: ${traitLabels(weakest)}.`;
}

/** Side-by-side stat cards. Picking traits scores each platform against them. */
export function PlatformCompare({
  items,
  initialTraits,
  renderAction,
}: {
  items: PlatformItem[];
  initialTraits: TraitId[];
  renderAction: (item: PlatformItem) => ReactNode;
}) {
  const [picked, setPicked] = useState<TraitId[]>(initialTraits);
  const comparing = items.length > 1;

  const scores = items.map((item) =>
    picked.reduce((sum, id) => sum + PLATFORMS[item.platform].ratings[id], 0)
  );
  const topScore = Math.max(...scores);
  const best = comparing && picked.length ? items.filter((_, i) => scores[i] === topScore) : [];
  const warnings = new Set(items.flatMap((i) => i.warning ?? []));

  const toggle = (id: TraitId) =>
    setPicked((p) => (p.includes(id) ? p.filter((t) => t !== id) : [...p, id]));

  let columns = "";
  if (items.length === 2 || items.length === 4) columns = "sm:grid-cols-2";
  else if (comparing) columns = "sm:grid-cols-2 md:grid-cols-3";

  return (
    <div className="space-y-5 px-5 py-6 sm:px-8">
      {comparing && (
        <div className="print:hidden">
          <h2 id="traits-heading" className="text-lg font-semibold">
            What matters most to you?
          </h2>
          <div role="group" aria-labelledby="traits-heading" className="mt-3 flex flex-wrap gap-2">
            {TRAITS.map((t) => {
              const on = picked.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(t.id)}
                  className={`min-h-11 border-2 px-4 py-1.5 text-sm font-medium transition-colors ${
                    on ? "border-ink bg-ink text-white" : "border-ink/30 bg-card hover:border-ink"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          <p aria-live="polite" className="mt-3 min-h-12 text-[15px] text-ink/80">
            {summarize(items, best)}
          </p>
        </div>
      )}

      {[...warnings].map((w) => (
        <div key={w.title} className="flex gap-3 border-2 border-destructive bg-destructive/5 p-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <div>
            <p className="font-bold text-destructive">
              {w.title}: {listFormat.format(items.filter((i) => i.warning === w).map((i) => i.title.toLowerCase()))}
            </p>
            <p className="mt-1 text-[15px]">{w.body}</p>
          </div>
        </div>
      ))}

      <ul className={`grid gap-4 ${columns}`}>
        {items.map((item, i) => (
          <PlatformCard
            key={item.platform}
            item={item}
            picked={picked}
            match={comparing && picked.length ? `${scores[i]} of ${picked.length * MAX_RATING}` : null}
            isBest={best.includes(item) && best.length < items.length}
            action={renderAction(item)}
          />
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        Ratings are our general opinion, out of {MAX_RATING}. Higher is always better.
      </p>
    </div>
  );
}

function PlatformCard({
  item,
  picked,
  match,
  isBest,
  action,
}: {
  item: PlatformItem;
  picked: TraitId[];
  match: string | null;
  isBest: boolean;
  action: ReactNode;
}) {
  const platform = PLATFORMS[item.platform];

  return (
    <li
      className={`flex min-w-0 break-inside-avoid flex-col border-2 border-ink bg-card ${
        isBest ? "ring-4 ring-brand" : ""
      }`}
    >
      <div className="bg-ink p-4 text-white">
        <p className="font-mono text-xs text-brand">{platform.role}</p>
        <h3 className="mt-1 text-lg font-semibold leading-snug sm:min-h-[2.75em]">{item.title}</h3>
        {match && (
          <p className="mt-1 text-sm text-white/85">
            Match: {match}
            {isBest && <span className="font-semibold text-white"> (closest)</span>}
          </p>
        )}
      </div>

      <div className="flex-1 space-y-4 p-4">
        <dl className="-mx-1.5">
          {TRAITS.map((t) => {
            const rating = platform.ratings[t.id];
            const on = picked.includes(t.id);
            return (
              <div key={t.id} className={`px-1.5 py-1.5 ${on ? "bg-brand/15" : ""}`}>
                <div className="flex justify-between text-[13px]">
                  <dt className={on ? "font-semibold" : undefined}>{t.label}</dt>
                  <dd>
                    {rating}/{MAX_RATING}
                  </dd>
                </div>
                <div className="mt-1 flex gap-1" aria-hidden>
                  {Array.from({ length: MAX_RATING }, (_, n) => (
                    <span
                      key={n}
                      className={`h-2 flex-1 ${n >= rating ? "bg-ink/10" : on ? "bg-brand" : "bg-ink"}`}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </dl>

        <PointList title="Strengths" points={platform.strengths} icon={<Plus className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />} />
        <PointList title="Weaknesses" points={platform.weaknesses} icon={<Minus className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />} />

        {platform.callout && (
          <p className="flex gap-2 bg-brand/15 p-3 text-sm font-medium">
            <Target className="mt-0.5 size-4 shrink-0" aria-hidden />
            {platform.callout}
          </p>
        )}
        {item.warning && (
          <p className="flex gap-2 border-2 border-destructive p-3 text-sm font-semibold text-destructive">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {item.warning.title}
          </p>
        )}
        {item.examples && (
          <div className="text-sm">
            <p className="font-semibold">{item.examples.length > 1 ? "Examples" : "Example"}</p>
            <p className="mt-0.5">{item.examples.join(", ")}</p>
            {item.examplesNote && <p className="mt-1.5 text-muted-foreground">{item.examplesNote}</p>}
          </div>
        )}
      </div>

      <div className="space-y-3 bg-muted p-4 text-sm">
        <p>
          <span className="font-semibold">Pick it if:</span> {item.body}
        </p>
        <div className="print:hidden">{action}</div>
      </div>
    </li>
  );
}

function PointList({ title, points, icon }: { title: string; points: string[]; icon: ReactNode }) {
  return (
    <div className="text-sm">
      <p className="font-semibold">{title}</p>
      <ul className="mt-1 space-y-1">
        {points.map((p) => (
          <li key={p} className="flex gap-2">
            {icon}
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}
