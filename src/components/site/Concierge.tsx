"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown } from "lucide-react";
import { BuckshotSpread } from "@/components/site/BuckshotSpread";
import { PlatformCompare, type PlatformItem } from "@/components/site/PlatformCompare";
import { RangeCard, type RangeSummary } from "@/components/site/RangeCard";
import {
  SECTIONS,
  SECTION_IDS,
  answerLabels,
  getReply,
  getSection,
  isAnswered,
  visibleQuestions,
  type Action,
  type Answers,
  type Question,
  type SectionId,
} from "@/lib/concierge";
import { CONCIERGE_SEEN_COOKIE } from "@/lib/concierge-cookie";
import { distanceMi, geocodeAddress } from "@/lib/geo";
import { traitsFromAnswers } from "@/lib/platforms";
import { supabase } from "@/lib/supabase/browser";
import { useConcierge, type ConciergeState } from "@/lib/use-concierge";

const DEFAULT_DISTANCE_MI = 25;

const primaryButton =
  "inline-flex min-h-13 items-center bg-ink px-7 font-semibold text-white hover:bg-brand transition-colors";
const secondaryButton =
  "inline-flex min-h-11 items-center border border-ink px-4 text-sm font-semibold hover:bg-ink hover:text-white transition-colors";
const textButton =
  "inline-flex min-h-13 items-center px-2 font-medium underline underline-offset-4 hover:text-brand transition-colors";

const stepHref = (step: SectionId | "plan") => `/concierge?step=${step}`;

function directoryHref(path: "/stores" | "/ffls" | "/ranges", zip: string, radiusMi: number) {
  return isZip(zip) ? `${path}?near=${zip}&radius=${radiusMi}` : path;
}

function isZip(value: string) {
  return /^\d{5}$/.test(value);
}

/** The first section after `from` (wrapping round) with no answer and no skip. */
function nextOpenSection(status: ConciergeState["status"], from?: SectionId): SectionId | null {
  const start = from ? SECTION_IDS.indexOf(from) + 1 : 0;
  const ordered = [...SECTION_IDS.slice(start), ...SECTION_IDS.slice(0, start)];
  return ordered.find((id) => id !== from && !status[id]) ?? null;
}

export function Concierge() {
  const router = useRouter();
  const step = useSearchParams().get("step");
  const concierge = useConcierge();
  const { answers, status, zip, ready, update } = concierge;

  useEffect(() => {
    document.cookie = `${CONCIERGE_SEEN_COOKIE}=1; path=/; max-age=31536000; samesite=lax`;
  }, []);

  if (step == null || (step !== "plan" && !SECTION_IDS.includes(step as SectionId))) {
    return <Welcome concierge={concierge} />;
  }

  // Answers live in browser storage; wait for them so saved sections don't flash as blank.
  if (!ready) return <main className="min-h-[60vh]" />;

  const goToNext = (from: SectionId, nextStatus = status) =>
    router.push(stepHref(nextOpenSection(nextStatus, from) ?? "plan"));

  return (
    <main>
      <SectionNav current={step} status={status} />
      <div className="mx-auto max-w-[860px] px-6 pt-11 pb-20">
        {step === "plan" ? (
          <Plan concierge={concierge} />
        ) : (
          <SectionStep
            key={step}
            id={step as SectionId}
            answers={answers}
            answered={status[step as SectionId] === "answered"}
            zip={zip}
            nextId={nextOpenSection(status, step as SectionId)}
            onSubmit={(sectionAnswers) =>
              update({
                answers: { ...answers, ...sectionAnswers },
                status: { ...status, [step]: "answered" },
              })
            }
            onSkip={() => {
              const id = step as SectionId;
              const kept = { ...answers };
              for (const q of getSection(id).questions) delete kept[q.id];
              const nextStatus = { ...status, [id]: "skipped" as const };
              update({ answers: kept, status: nextStatus });
              goToNext(id, nextStatus);
            }}
          />
        )}
      </div>
    </main>
  );
}

function Welcome({ concierge }: { concierge: ReturnType<typeof useConcierge> }) {
  const router = useRouter();
  const { status, zip, update } = concierge;
  const started = Object.keys(status).length > 0;
  const next = nextOpenSection(status);

  let startLabel = "Start with eligibility";
  if (!next) startLabel = "See my plan";
  else if (started) startLabel = `Continue: ${getSection(next).name}`;

  return (
    <main className="border-b border-ink/10 bg-cement/30">
      <div className="mx-auto grid max-w-7xl gap-12 px-6 py-14 md:py-20 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h1 className="text-5xl md:text-6xl font-bold tracking-tight text-balance">
            Buying a firearm? Start here.
          </h1>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">
            Answer what you like and skip the rest. After each section you get recommendations, with
            local shops and ranges to match.
          </p>

          <form
            className="mt-6"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(stepHref(next ?? "plan"));
            }}
          >
            <label htmlFor="concierge-zip" className="block text-sm font-semibold">
              ZIP code (optional)
            </label>
            <input
              id="concierge-zip"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={5}
              value={zip}
              onChange={(e) => update({ zip: e.target.value.replace(/\D/g, "") })}
              placeholder="e.g. 95110"
              className="mt-2 h-13 w-full max-w-[300px] border-2 border-ink bg-card px-4 placeholder:text-muted-foreground focus:outline-none focus:ring-4 focus:ring-brand/20"
            />
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button type="submit" className={primaryButton}>
                {startLabel}
              </button>
              <button
                type="button"
                className={textButton}
                onClick={() => {
                  // "/" may be the current page; refresh so it re-renders as the directory.
                  router.push("/");
                  router.refresh();
                }}
              >
                Just browse shops
              </button>
            </div>
          </form>
          <p className="mt-5 max-w-md text-sm text-muted-foreground">
            Your answers stay in this browser. We don’t send them to shops. Your ZIP code is used
            only to look up distances.
          </p>
        </div>

        <div>
          <h2 className="mb-3 font-semibold">Or jump to one question</h2>
          <ul className="border-2 border-ink bg-card divide-y divide-ink/15">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <Link
                  href={stepHref(s.id)}
                  className="group flex min-h-19 items-center gap-4 px-5 py-4"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold leading-snug group-hover:text-brand transition-colors">
                      {s.ask}
                    </span>
                    <span className="block text-sm text-muted-foreground">
                      {s.name}
                      {status[s.id] && `, ${status[s.id]}`}
                    </span>
                  </span>
                  <ArrowRight className="size-5 shrink-0 text-brand" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}

function SectionNav({ current, status }: { current: string; status: ConciergeState["status"] }) {
  const currentRef = useRef<HTMLAnchorElement>(null);

  // On phones the strip scrolls sideways; keep the current section in view.
  useEffect(() => {
    const link = currentRef.current;
    const strip = link?.parentElement;
    if (link && strip) {
      const padding = parseFloat(getComputedStyle(strip).paddingLeft);
      strip.scrollLeft = link.offsetLeft - strip.offsetLeft - padding;
    }
  }, [current]);

  return (
    <nav aria-label="Concierge sections" className="border-b border-ink/10 bg-cement/30 print:hidden">
      <div className="no-scrollbar mx-auto flex max-w-7xl overflow-x-auto px-6">
        {SECTIONS.map((s) => {
          const isCurrent = s.id === current;
          const label =
            status[s.id] === "answered"
              ? "Answered"
              : status[s.id] === "skipped"
                ? "Skipped"
                : isCurrent
                  ? "In progress"
                  : "Not started";
          return (
            <Link
              key={s.id}
              ref={isCurrent ? currentRef : undefined}
              href={stepHref(s.id)}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex min-h-17 flex-[1_0_142px] flex-col border-b-4 pt-3.5 pr-3 pb-2.5 text-sm ${
                isCurrent
                  ? "border-brand font-bold"
                  : status[s.id] === "answered"
                    ? "border-ink font-medium"
                    : "border-transparent font-medium"
              }`}
            >
              {s.name}
              <span className="text-xs font-normal text-muted-foreground">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

interface SectionStepProps {
  id: SectionId;
  answers: Answers;
  answered: boolean;
  zip: string;
  nextId: SectionId | null;
  onSubmit: (sectionAnswers: Answers) => void;
  onSkip: () => void;
}

/** One section: its questions, then the reply once they're submitted. */
function SectionStep({ id, answers, answered, zip, nextId, onSubmit, onSkip }: SectionStepProps) {
  const [editing, setEditing] = useState(!answered);
  const headingRef = useRef<HTMLHeadingElement>(null);

  function show(view: "questions" | "reply") {
    setEditing(view === "questions");
    window.scrollTo(0, 0);
    // The new heading exists only after React re-renders.
    requestAnimationFrame(() => headingRef.current?.focus({ preventScroll: true }));
  }

  if (editing) {
    return (
      <Questions
        id={id}
        initial={answers}
        headingRef={headingRef}
        onSubmit={(a) => {
          onSubmit(a);
          show("reply");
        }}
        onSkip={onSkip}
      />
    );
  }
  return (
    <SectionReply
      id={id}
      answers={answers}
      zip={zip}
      nextId={nextId}
      headingRef={headingRef}
      onEdit={() => show("questions")}
    />
  );
}

function Questions({
  id,
  initial,
  headingRef,
  onSubmit,
  onSkip,
}: {
  id: SectionId;
  initial: Answers;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onSubmit: (a: Answers) => void;
  onSkip: () => void;
}) {
  const section = getSection(id);
  const [draft, setDraft] = useState<Answers>(() =>
    Object.fromEntries(section.questions.map((q) => [q.id, initial[q.id]]))
  );
  const [error, setError] = useState(false);
  const questions = visibleQuestions(section, draft);

  function choose(q: Question, value: string | undefined) {
    setError(false);
    setDraft((d) => ({ ...d, [q.id]: value }));
  }

  function toggle(q: Question, value: string) {
    setError(false);
    setDraft((d) => {
      const current = d[q.id];
      if (!q.multi) return { ...d, [q.id]: current === value ? undefined : value };
      const list = Array.isArray(current) ? current : [];
      return {
        ...d,
        [q.id]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value],
      };
    });
  }

  return (
    <form
      className="space-y-9"
      onSubmit={(e) => {
        e.preventDefault();
        if (!questions.some((q) => isAnswered(draft[q.id]))) {
          setError(true);
          return;
        }
        // Clear follow-ups that no longer apply, so they can't affect the reply.
        const asked = new Set(questions.map((q) => q.id));
        onSubmit(
          Object.fromEntries(
            section.questions.map((q) => [q.id, asked.has(q.id) ? draft[q.id] : undefined])
          )
        );
      }}
    >
      <div>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-3xl md:text-[42px] font-bold leading-tight tracking-tight text-balance outline-none"
        >
          {section.ask}
        </h1>
        <p className="mt-2.5 max-w-[60ch] text-muted-foreground">{section.intro}</p>
      </div>

      {questions.map((q) => {
        const value = draft[q.id];
        return (
          <fieldset key={q.id} aria-describedby={q.help ? `${q.id}-help` : undefined}>
            <legend className="text-lg font-semibold leading-snug">{q.text}</legend>
            {q.help && (
              <p id={`${q.id}-help`} className="mt-1 max-w-[64ch] text-sm text-muted-foreground">
                {q.help}
              </p>
            )}
            {q.selectPlaceholder ? (
              <div className="relative mt-3 max-w-sm">
                <select
                  aria-label={q.text}
                  aria-describedby={q.help ? `${q.id}-help` : undefined}
                  value={typeof value === "string" ? value : ""}
                  onChange={(e) => choose(q, e.target.value || undefined)}
                  className="h-13 w-full cursor-pointer appearance-none border-2 border-ink bg-card pl-4 pr-11 font-medium focus:outline-none focus:ring-4 focus:ring-brand/20"
                >
                  <option value="">{q.selectPlaceholder}</option>
                  {q.options.map((o) => (
                    <option key={o.value} value={o.value} disabled={o.disabled}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-4 top-1/2 size-5 -translate-y-1/2"
                  aria-hidden
                />
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {q.options.map((o) => {
                  const on = Array.isArray(value) ? value.includes(o.value) : value === o.value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(q, o.value)}
                      className={`min-h-12 border-2 px-4.5 py-2 text-left text-[15px] font-medium transition-colors ${
                        on ? "border-ink bg-ink text-white" : "border-ink/30 bg-card hover:border-ink"
                      }`}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
        );
      })}

      <div className="border-t border-ink pt-6">
        {error && (
          <p role="alert" className="mb-3 text-sm font-medium text-destructive">
            Pick at least one answer, or skip this section.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={primaryButton}>
            Get recommendations
          </button>
          <button type="button" className={textButton} onClick={onSkip}>
            Skip this section
          </button>
        </div>
      </div>
    </form>
  );
}

function SectionReply({
  id,
  answers,
  zip,
  nextId,
  headingRef,
  onEdit,
}: {
  id: SectionId;
  answers: Answers;
  zip: string;
  nextId: SectionId | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onEdit: () => void;
}) {
  const reply = getReply(id, answers);
  const radiusMi = Number(answers.distance) || DEFAULT_DISTANCE_MI;
  const platforms = reply.items.filter((i): i is PlatformItem => i.platform != null);
  const hasShotgun = platforms.some((i) => i.platform.startsWith("shotgun"));

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">You said:</span>
        {answerLabels(getSection(id), answers).map((label) => (
          <span key={label} className="bg-cement px-2.5 py-1">
            {label}
          </span>
        ))}
        <button
          type="button"
          onClick={onEdit}
          className="min-h-11 px-2 font-semibold underline underline-offset-4 hover:text-brand transition-colors"
        >
          Change answers
        </button>
      </div>

      <section className="border-2 border-ink bg-card">
        <div className="bg-ink px-5 py-7 text-white sm:px-8">
          <p className="mb-2.5 font-mono text-[13px] text-brand">Concierge</p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-[26px] md:text-4xl font-bold leading-[1.15] tracking-tight text-balance outline-none"
          >
            {reply.title}
          </h1>
          <p className="mt-3 max-w-[62ch] text-pretty text-white/85">{reply.lead}</p>
        </div>
        {platforms.length > 0 && (
          <PlatformCompare
            items={platforms}
            initialTraits={traitsFromAnswers(answers)}
            renderAction={(item) =>
              item.action && <ActionLink action={item.action} zip={zip} radiusMi={radiusMi} />
            }
          />
        )}
        <ul className={`divide-y divide-ink/10 ${platforms.length > 0 ? "border-t border-ink/10" : ""}`}>
          {reply.items.filter((i) => !i.platform).map((item) => (
            <li
              key={item.tag + item.title}
              className="flex flex-col gap-x-6 gap-y-1 px-5 py-5 sm:flex-row sm:px-8"
            >
              {/* Darker than text-brand, which is too faint at this size on white. */}
              <span className="shrink-0 font-mono text-[13px] leading-7 text-[#a83c08] sm:w-28">
                {item.tag}
              </span>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">{item.title}</h2>
                <p className="mt-0.5 max-w-[62ch] text-[15px] text-ink/80">{item.body}</p>
                {item.action && (
                  <div className="mt-3">
                    <ActionLink action={item.action} zip={zip} radiusMi={radiusMi} />
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t border-ink/10 bg-muted/60 px-5 py-4 text-sm text-muted-foreground sm:px-8">
          {reply.note}
        </p>
      </section>

      {hasShotgun && <BuckshotSpread />}
      {id === "training" && <NearbyRanges zip={zip} radiusMi={radiusMi} />}

      <div className="flex flex-wrap items-center gap-3">
        <Link href={stepHref(nextId ?? "plan")} className={primaryButton}>
          {nextId ? `Next: ${getSection(nextId).name}` : "See my plan"}
        </Link>
        {nextId && (
          <Link href={stepHref("plan")} className={textButton}>
            Finish and see my plan
          </Link>
        )}
      </div>
    </div>
  );
}

function ActionLink({ action, zip, radiusMi }: { action: Action; zip: string; radiusMi: number }) {
  switch (action.kind) {
    case "section":
      return (
        <Link href={stepHref(action.section)} className={secondaryButton}>
          {action.label}
        </Link>
      );
    case "link":
      return (
        <a href={action.href} target="_blank" rel="noopener noreferrer" className={secondaryButton}>
          {action.label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      );
    case "shops":
      return (
        <Link href={directoryHref("/stores", zip, radiusMi)} className={secondaryButton}>
          {action.label}
        </Link>
      );
    case "ffls":
      return (
        <Link href={directoryHref("/ffls", zip, radiusMi)} className={secondaryButton}>
          {action.label}
        </Link>
      );
    case "ranges":
      return (
        <Link href={directoryHref("/ranges", zip, radiusMi)} className={secondaryButton}>
          {action.label}
        </Link>
      );
    case "stock":
      return <StockLink term={action.term} zip={zip} radiusMi={radiusMi} />;
  }
}

/** Links to search results when shops list a match, or to the shops themselves when none do. */
function StockLink({ term, zip, radiusMi }: { term: string; zip: string; radiusMi: number }) {
  const count = useQuery({
    queryKey: ["concierge-stock", term],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_inventory_filtered", {
        p_store_id: null,
        p_page_num: 1,
        p_page_size: 1,
        p_in_stock_only: false,
        p_search: term,
        p_filters: [],
      });
      if (error) throw error;
      return (data as { total: number }).total;
    },
  });

  if (count.data === 0) {
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href={directoryHref("/stores", zip, radiusMi)} className={secondaryButton}>
          Ask a local shop
        </Link>
        <span className="text-sm text-muted-foreground">None listed online right now.</span>
      </div>
    );
  }
  return (
    <Link href={`/search?q=${encodeURIComponent(term)}`} className={secondaryButton}>
      {count.data ? `See ${count.data} in local shops` : "Search local shops"}
    </Link>
  );
}

interface RangeRow extends RangeSummary {
  latitude: number | null;
  longitude: number | null;
}

function NearbyRanges({ zip, radiusMi }: { zip: string; radiusMi: number }) {
  const hasZip = isZip(zip);
  const ranges = useQuery({
    queryKey: ["concierge-ranges"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ranges")
        .select("id, name, city, state, logo_url, primary_color_hex, url_extension, latitude, longitude")
        .order("name");
      if (error) throw error;
      return data as RangeRow[];
    },
  });
  const origin = useQuery({
    queryKey: ["geocode", zip],
    enabled: hasZip,
    staleTime: Infinity,
    queryFn: () => geocodeAddress(zip),
  });

  if (ranges.isLoading || origin.isLoading) {
    return <p className="text-sm text-muted-foreground">Looking for ranges…</p>;
  }
  if (ranges.isError || !ranges.data) {
    return <p className="text-sm text-destructive">We couldn’t load ranges. Try again in a moment.</p>;
  }

  let shown: RangeSummary[] = ranges.data;
  const from = origin.data;
  if (from) {
    shown = ranges.data
      .filter((r) => r.latitude != null && r.longitude != null)
      .map((r) => ({ ...r, distanceMi: distanceMi(from, { lat: r.latitude!, lng: r.longitude! }) }))
      .filter((r) => r.distanceMi <= radiusMi)
      .sort((a, b) => a.distanceMi - b.distanceMi);
  }

  return (
    <section>
      <h2 className="text-xl font-bold">
        {from ? `Ranges within ${radiusMi} miles of ${zip}` : "Ranges in the network"}
      </h2>
      {!from && (
        <p className="mt-1 text-sm text-muted-foreground">
          {hasZip ? (
            "We couldn’t find that ZIP code, so these aren’t sorted by distance."
          ) : (
            <>
              <Link href="/concierge" className="underline underline-offset-4 hover:text-brand">
                Add your ZIP code
              </Link>{" "}
              to see the closest ones first.
            </>
          )}
        </p>
      )}
      {shown.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          None in our directory that close yet.{" "}
          <Link href="/ranges" className="underline underline-offset-4 hover:text-brand">
            See all ranges
          </Link>
        </p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {shown.slice(0, 4).map((r) => (
            <RangeCard key={r.id} range={r} />
          ))}
        </div>
      )}
    </section>
  );
}

function Plan({ concierge }: { concierge: ReturnType<typeof useConcierge> }) {
  const router = useRouter();
  const { answers, status, zip, answeredCount, reset } = concierge;

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight">Your plan</h1>
        <p className="mt-2.5 max-w-[60ch] text-muted-foreground">
          {answeredCount === 0
            ? "You haven’t answered any sections yet. Pick one to begin."
            : answeredCount === SECTIONS.length
              ? "You’ve answered every section. Change any of them whenever you like."
              : `You’ve answered ${answeredCount} of ${SECTIONS.length} sections. Come back to the others whenever you like.`}
        </p>
      </div>

      <ul className="border-2 border-ink bg-card divide-y divide-ink/15">
        {SECTIONS.map((s) => {
          const reply = status[s.id] === "answered" ? getReply(s.id, answers) : null;
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-5 sm:px-7">
              <div className="min-w-0 flex-[1_1_300px]">
                <p className="text-sm text-muted-foreground">{s.name}</p>
                <h2
                  className={`mt-0.5 text-lg font-semibold leading-snug ${reply ? "" : "text-muted-foreground"}`}
                >
                  {reply ? reply.title : s.ask}
                </h2>
                <p className="mt-0.5 text-[15px] text-ink/80">
                  {reply
                    ? `${reply.items[0].tag}: ${reply.items[0].title}`
                    : "You haven’t answered this one."}
                </p>
              </div>
              <Link href={stepHref(s.id)} className={`${secondaryButton} print:hidden`}>
                {reply ? "View" : "Answer"}
                <span className="sr-only"> {s.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href={directoryHref("/stores", zip, DEFAULT_DISTANCE_MI)} className={primaryButton}>
          See shops near me
        </Link>
        {answeredCount > 0 && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-13 items-center border-2 border-ink px-6 font-semibold hover:bg-ink hover:text-white transition-colors"
          >
            Print or save as PDF
          </button>
        )}
        <button
          type="button"
          className={textButton}
          onClick={() => {
            reset();
            router.push("/concierge");
          }}
        >
          Clear answers and start over
        </button>
      </div>
    </div>
  );
}
