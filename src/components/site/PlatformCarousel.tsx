"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Minus, Plus, Target, TriangleAlert } from "lucide-react";
import { BuckshotSpreadDialog } from "@/components/site/BuckshotSpreadDialog";
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel";
import { CostCompareDialog } from "@/components/site/CostCompareDialog";
import { ExampleTiles } from "@/components/site/ExampleTiles";
import type { Action, ReplyItem } from "@/lib/concierge";
import { usePlatformExamples, type PlatformExample } from "@/lib/platform-examples";
import { PLATFORMS, TRAITS, matchScore, type Platform, type TraitId } from "@/lib/platforms";

const MAX_RATING = 5;

const arrowButton =
  "flex size-11 cursor-pointer items-center justify-center border-2 border-ink transition-colors hover:bg-ink hover:text-white aria-disabled:cursor-default aria-disabled:border-ink/20 aria-disabled:bg-transparent aria-disabled:text-ink/30";

/** Recommended types one at a time, closest match first. Picking traits re-ranks them. */
export function PlatformCarousel({
  items,
  initialTraits,
  renderAction,
}: {
  /** In order of preference, which breaks ties. Types without ratings go last. */
  items: ReplyItem[];
  initialTraits: TraitId[];
  renderAction: (action: Action) => ReactNode;
}) {
  const { data: allExamples = [] } = usePlatformExamples();
  const [picked, setPicked] = useState<TraitId[]>(initialTraits);
  const [api, setApi] = useState<CarouselApi>();
  const [index, setIndex] = useState(0);
  const [height, setHeight] = useState<number>();
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

  const score = (item: ReplyItem) => (item.platform ? matchScore(item.platform, picked) : -1);
  const slides = [...items].sort((a, b) => score(b) - score(a));
  const topScore = score(slides[0]);
  const tied = slides.filter((s) => score(s) === topScore).length > 1;
  const examplesFor = ({ examples }: ReplyItem) =>
    allExamples.filter(
      (e) =>
        e.platform === examples?.group &&
        (!examples.gauge || e.gauges?.includes(examples.gauge))
    );
  const hasMany = slides.length > 1;

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setIndex(api.selectedScrollSnap());
    api.on("select", onSelect).on("reInit", onSelect);
    return () => {
      api.off("select", onSelect).off("reInit", onSelect);
    };
  }, [api]);

  // Fit the current card, so short ones don't sit above a gap the size of the tallest.
  const currentTitle = slides[index]?.title;
  useEffect(() => {
    const slide = slideRefs.current[index];
    if (!slide) return;
    const observer = new ResizeObserver(() => setHeight(slide.offsetHeight));
    observer.observe(slide);
    return () => observer.disconnect();
  }, [index, currentTitle]);

  function toggle(id: TraitId) {
    setPicked((p) => (p.includes(id) ? p.filter((t) => t !== id) : [...p, id]));
    api?.scrollTo(0, true);
  }

  let position = `${index + 1} of ${slides.length}`;
  if (picked.length && score(slides[index]) === topScore) {
    position += tied ? ": tied for closest match" : ": closest match";
  }

  return (
    <div className="space-y-4 px-5 py-6 sm:px-8">
      <Carousel
        setApi={setApi}
        opts={{ align: "start" }}
        aria-label="Types that fit your answers"
        // Replaces the default handler, which also reacts to keys pressed in the cards' dialogs.
        onKeyDownCapture={(e) => {
          if (!e.currentTarget.contains(e.target as Node)) return;
          if (e.key === "ArrowLeft") api?.scrollPrev();
          if (e.key === "ArrowRight") api?.scrollNext();
        }}
      >
        {hasMany && (
          <div className="mb-3 flex items-center justify-between gap-4 print:hidden">
            <p aria-live="polite" className="font-semibold">
              {position}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Previous type"
                aria-disabled={index === 0}
                onClick={() => api?.scrollPrev()}
                className={arrowButton}
              >
                <ArrowLeft className="size-5" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Next type"
                aria-disabled={index === slides.length - 1}
                onClick={() => api?.scrollNext()}
                className={arrowButton}
              >
                <ArrowRight className="size-5" aria-hidden />
              </button>
            </div>
          </div>
        )}
        <div style={{ height }} className="overflow-clip transition-[height] motion-reduce:transition-none">
          <CarouselContent className="items-start">
            {slides.map((item, i) => (
              <CarouselItem
                key={item.title}
                ref={(el) => {
                  slideRefs.current[i] = el;
                }}
                aria-label={`${i + 1} of ${slides.length}: ${item.title}`}
                inert={i !== index}
              >
                <TypeCard
                  item={item}
                  picked={picked}
                  match={
                    hasMany && item.platform && picked.length
                      ? `${score(item)} of ${picked.length * MAX_RATING}`
                      : null
                  }
                  examples={examplesFor(item)}
                  renderAction={renderAction}
                />
              </CarouselItem>
            ))}
          </CarouselContent>
        </div>
      </Carousel>

      <p className="text-sm text-muted-foreground">
        Ratings are our general opinion, out of {MAX_RATING}. Higher is always better.
        {picked.length > 0 && " Highlighted traits count toward the match."}
      </p>

      {hasMany && (
        <details className="print:hidden">
          <summary className="w-fit cursor-pointer py-2 font-semibold underline-offset-4 hover:underline">
            Change what matters to you
          </summary>
          <div role="group" aria-label="What matters to you" className="mt-2 flex flex-wrap gap-2">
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
        </details>
      )}
    </div>
  );
}

function TypeCard({
  item,
  picked,
  match,
  examples,
  renderAction,
}: {
  item: ReplyItem;
  picked: TraitId[];
  match: string | null;
  examples: PlatformExample[];
  renderAction: (action: Action) => ReactNode;
}) {
  const platform = item.platform && PLATFORMS[item.platform];

  return (
    <div className="border-2 border-ink bg-card">
      <div className="bg-ink p-4 text-white">
        {platform && <p className="font-mono text-xs text-brand">{platform.role}</p>}
        <h2 className="mt-1 text-xl font-semibold leading-snug">{item.title}</h2>
        {match && <p className="mt-1 text-sm text-white/85">Match: {match}</p>}
      </div>

      {platform && (
        <div className="grid gap-x-8 gap-y-4 p-4 sm:grid-cols-2">
          <Ratings ratings={platform.ratings} picked={picked} />
          <div className="space-y-4">
            <PointList
              title="Strengths"
              points={platform.strengths}
              icon={<Plus className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />}
            />
            <PointList
              title="Weaknesses"
              points={platform.weaknesses}
              icon={<Minus className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />}
            />
            {platform.callout && (
              <BuckshotSpreadDialog
                trigger={
                  <button
                    type="button"
                    className="flex w-full cursor-pointer gap-2 bg-brand/15 p-3 text-left text-sm font-medium underline underline-offset-4 transition-colors hover:bg-brand/30"
                  >
                    <Target className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {platform.callout}
                  </button>
                }
              />
            )}
          </div>
        </div>
      )}

      {examples.length > 0 && (
        <div className={`px-4 pb-4 ${platform ? "" : "pt-4"}`}>
          <ExampleTiles
            examples={examples}
            renderShopLink={(term) => renderAction({ kind: "stock", term })}
          />
        </div>
      )}

      {item.warning && (
        <div className="mx-4 mb-4 flex gap-3 border-2 border-destructive bg-destructive/5 p-4">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
          <div>
            <p className="font-bold text-destructive">{item.warning.title}</p>
            <p className="mt-1 text-[15px]">{item.warning.body}</p>
          </div>
        </div>
      )}

      <div className="space-y-3 bg-muted p-4 text-sm">
        <p>
          {platform && <span className="font-semibold">Pick it if: </span>}
          {item.body}
        </p>
        {item.action && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 print:hidden">
            {renderAction(item.action)}
            {item.action.kind === "stock" && (
              <CostCompareDialog
                stockTerm={item.action.term}
                ammo={item.ammo ?? []}
                examples={examples}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Ratings({ ratings, picked }: { ratings: Platform["ratings"]; picked: TraitId[] }) {
  return (
    <dl className="-mx-1.5">
      {TRAITS.map((t) => {
        const rating = ratings[t.id];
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
