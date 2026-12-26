"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { supabase } from "@/lib/supabase/browser";
import { FflCard, type FflSummary } from "@/components/site/FflCard";
import { LocationRadiusFilter, type LocationRadiusValue } from "@/components/site/LocationRadiusFilter";

interface FflsNearResponse {
  data: FflSummary[];
  page: number;
  total: number;
  page_size: number;
  total_pages: number;
}

const LICENSE_TYPES = [
  { value: null, label: "All" },
  { value: "01", label: "Dealers" },
  { value: "07", label: "Manufacturers" },
];

/** Delays a changing value, so dragging the slider or typing sends one request. */
function useDebounced<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export default function FflsPage() {
  return (
    <Suspense>
      <FflsPageInner />
    </Suspense>
  );
}

function FflsPageInner() {
  const searchParams = useSearchParams();
  const [locationFilter, setLocationFilter] = useState<LocationRadiusValue | null>(null);
  const [search, setSearch] = useState("");
  const [licenseType, setLicenseType] = useState<string | null>(null);

  const coords = locationFilter?.coords ?? null;
  const radiusMi = useDebounced(locationFilter?.radiusMi);
  const debouncedSearch = useDebounced(search.trim());

  const ffls = useInfiniteQuery({
    queryKey: ["ffls-near", coords, radiusMi, debouncedSearch, licenseType],
    enabled: coords != null && radiusMi != null,
    placeholderData: keepPreviousData,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await supabase.rpc("get_ffls_near", {
        p_lat: coords!.lat,
        p_lng: coords!.lng,
        p_radius_mi: radiusMi,
        p_search: debouncedSearch || null,
        p_license_type: licenseType,
        p_page: pageParam,
      });
      if (error) throw error;
      return data as FflsNearResponse;
    },
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
  });

  // Previous results stay in the query while it's disabled, so check for a location too.
  const pages = coords ? ffls.data?.pages : undefined;
  const results = pages?.flatMap((p) => p.data) ?? [];
  const total = pages?.[0]?.total ?? 0;

  return (
    <main className="mx-auto max-w-7xl px-6 py-16">
      <div className="mb-10 border-b border-ink pb-6">
        <p className="font-mono text-xs uppercase tracking-widest text-brand mb-6">
          [ The Directory ]
        </p>

        <LocationRadiusFilter
          className="mb-6"
          entityLabel="FFL"
          entityLabelPlural="FFLs"
          resultCount={total}
          onChange={setLocationFilter}
          initialLocation={searchParams.get("near") ?? undefined}
          initialRadiusMi={Number(searchParams.get("radius")) || undefined}
        />

        <h1 className="text-4xl font-bold tracking-tight">FFLs Near You</h1>
        <p className="mt-2 text-muted-foreground max-w-xl">
          Licensed dealers and manufacturers from the ATF&apos;s monthly list. Call ahead: not every
          licensee has a storefront or accepts transfers.
        </p>

        <div className="mt-6 flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search FFLs by name, city, or ZIP"
              placeholder="Search by name, city, or ZIP"
              className="h-11 w-full border border-ink/20 bg-card pl-10 pr-3 text-sm placeholder:text-ink/40 focus:outline-none focus:ring-4 focus:ring-brand/20"
            />
          </div>
          <div className="flex border-2 border-ink" role="group" aria-label="License type">
            {LICENSE_TYPES.map(({ value, label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={licenseType === value}
                onClick={() => setLicenseType(value)}
                className={`h-10 flex-1 px-4 text-xs font-mono font-bold uppercase tracking-widest transition-colors ${
                  licenseType === value ? "bg-ink text-white" : "hover:bg-ink/5"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!coords && (
        <p className="text-sm text-muted-foreground">Enter a location above to see FFLs near you.</p>
      )}
      {coords && ffls.isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
      {coords && ffls.isError && (
        <p className="text-destructive font-mono text-xs">Failed to load FFLs.</p>
      )}
      {pages && !ffls.isError && results.length === 0 && (
        <p className="text-sm text-muted-foreground">No FFLs match. Try a larger radius.</p>
      )}

      <div
        className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 transition-opacity ${
          ffls.isPlaceholderData ? "opacity-50" : ""
        }`}
      >
        {results.map((f) => (
          <FflCard key={f.ffl_key} ffl={f} />
        ))}
      </div>

      {pages && ffls.hasNextPage && (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => ffls.fetchNextPage()}
            disabled={ffls.isFetching}
            className="h-11 border-2 border-ink px-6 text-xs font-mono font-bold uppercase tracking-widest hover:bg-ink hover:text-white transition-colors disabled:opacity-50"
          >
            {ffls.isFetchingNextPage
              ? "Loading…"
              : `Show more (${results.length.toLocaleString()} of ${total.toLocaleString()})`}
          </button>
        </div>
      )}
    </main>
  );
}
