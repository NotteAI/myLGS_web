import type { Metadata } from "next";
import { Suspense } from "react";
import { Concierge } from "@/components/site/Concierge";

export const metadata: Metadata = {
  title: "Concierge — my LGS",
  description:
    "Answer a few questions and get recommendations on eligibility, the buying process, what to buy, training, and safe storage.",
};

export default function ConciergePage() {
  return (
    <Suspense>
      <Concierge />
    </Suspense>
  );
}
