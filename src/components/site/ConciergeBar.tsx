"use client";

import Link from "next/link";
import { SECTIONS } from "@/lib/concierge";
import { useConcierge } from "@/lib/use-concierge";

/** Home page strip that leads back into the Concierge. */
export function ConciergeBar() {
  const { answeredCount } = useConcierge();
  const started = answeredCount > 0;

  return (
    <div className="bg-ink text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-3">
        <p className="text-sm">
          {started
            ? `Your Concierge plan: ${answeredCount} of ${SECTIONS.length} sections answered.`
            : "New to this? The Concierge can walk you through it."}
        </p>
        <Link
          href={started ? "/concierge?step=plan" : "/concierge"}
          className="inline-flex h-11 items-center border border-white px-5 text-sm font-semibold hover:bg-white hover:text-ink transition-colors"
        >
          {started ? "Open my plan" : "Open Concierge"}
        </Link>
      </div>
    </div>
  );
}
