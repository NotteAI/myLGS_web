"use client";

import { useCallback, useEffect, useState } from "react";
import {
  SECTIONS,
  SECTION_IDS,
  isAnswered,
  keepValidAnswers,
  type Answers,
  type SectionId,
} from "@/lib/concierge";

export type SectionStatus = "answered" | "skipped";

export interface ConciergeState {
  answers: Answers;
  status: Partial<Record<SectionId, SectionStatus>>;
  zip: string;
}

const STORAGE_KEY = "mylgs-concierge";
/** Kept for the browser session only: too personal to leave on a shared computer. */
const SENSITIVE_QUESTIONS = ["history", "status", "idType", "household"];

const EMPTY: ConciergeState = { answers: {}, status: {}, zip: "" };

function load(): ConciergeState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    const sensitive = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    const status = { ...saved?.status };
    // A sensitive answer that has expired leaves its section's advice incomplete,
    // so ask for that section again rather than show a weaker recommendation.
    for (const id of saved?.sessionOnly ?? []) {
      const section = SECTIONS.find((s) => s.questions.some((q) => q.id === id));
      if (section && !isAnswered(sensitive?.[id])) delete status[section.id];
    }
    return {
      answers: keepValidAnswers({ ...saved?.answers, ...sensitive }),
      status,
      zip: saved?.zip ?? "",
    };
  } catch {
    return EMPTY;
  }
}

function save(state: ConciergeState) {
  const saved: Answers = {};
  const sensitive: Answers = {};
  for (const [id, value] of Object.entries(state.answers)) {
    (SENSITIVE_QUESTIONS.includes(id) ? sensitive : saved)[id] = value;
  }
  try {
    const sessionOnly = Object.keys(sensitive).filter((id) => isAnswered(sensitive[id]));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, answers: saved, sessionOnly }));
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(sensitive));
  } catch {
    // Storage blocked or full: the Concierge still works for this page view.
  }
}

/** Concierge answers, kept in this browser only. Nothing is sent to the server. */
export function useConcierge() {
  const [state, setState] = useState<ConciergeState>(EMPTY);
  // False until browser storage has been read (it isn't available during SSR).
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setState(load());
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) save(state);
  }, [ready, state]);

  const update = useCallback((patch: Partial<ConciergeState>) => {
    setState((s) => ({ ...s, ...patch }));
  }, []);

  const reset = useCallback(() => setState(EMPTY), []);

  const answeredCount = SECTION_IDS.filter((id) => state.status[id] === "answered").length;

  return { ...state, ready, update, reset, answeredCount };
}
