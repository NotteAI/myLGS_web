import { cookies } from "next/headers";
import { Suspense } from "react";
import { Concierge } from "@/components/site/Concierge";
import { HomeDirectory } from "@/components/site/HomeDirectory";
import { CONCIERGE_SEEN_COOKIE } from "@/lib/concierge-cookie";

/** First-time visitors get the Concierge; everyone else gets the directory. */
export default async function HomePage() {
  const seen = (await cookies()).has(CONCIERGE_SEEN_COOKIE);
  if (seen) return <HomeDirectory />;
  return (
    <Suspense>
      <Concierge />
    </Suspense>
  );
}
