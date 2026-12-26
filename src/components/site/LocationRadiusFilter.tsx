"use client";

import { useEffect, useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { geocodeAddress } from "@/lib/geo";

const MIN_RADIUS_MI = 1;
const MAX_RADIUS_MI = 200;
const DEFAULT_RADIUS_MI = 24;

export interface LocationRadiusValue {
  location: string;
  radiusMi: number;
  coords: { lat: number; lng: number } | null;
}

interface LocationRadiusFilterProps {
  /** Singular noun, e.g. "Shop", used in "N Shop(s) in range". */
  entityLabel: string;
  /** Plural noun, e.g. "Shops", used in "Showing Shops within N mi". */
  entityLabelPlural: string;
  /** Number of results currently shown, displayed as a live count. */
  resultCount: number;
  /** Called whenever location, radius, or resolved coordinates change. */
  onChange: (value: LocationRadiusValue) => void;
  /** Pre-fills the location and looks it up on load, e.g. from a "?near=" link. */
  initialLocation?: string;
  initialRadiusMi?: number;
  className?: string;
}

export function LocationRadiusFilter({
  entityLabel,
  entityLabelPlural,
  resultCount,
  onChange,
  initialLocation = "",
  initialRadiusMi = DEFAULT_RADIUS_MI,
  className = "",
}: LocationRadiusFilterProps) {
  const [location, setLocation] = useState(initialLocation);
  const [radiusMi, setRadiusMi] = useState(() =>
    Math.min(MAX_RADIUS_MI, Math.max(MIN_RADIUS_MI, initialRadiusMi || DEFAULT_RADIUS_MI))
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);

  function emit(next: Partial<LocationRadiusValue>) {
    const value = {
      location: next.location ?? location,
      radiusMi: next.radiusMi ?? radiusMi,
      coords: "coords" in next ? next.coords ?? null : coords,
    };
    onChange(value);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setLocateError("Geolocation isn't supported by this browser.");
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = { lat: position.coords.latitude, lng: position.coords.longitude };
        setCoords(next);
        setLocation("Current location");
        setLocating(false);
        emit({ location: "Current location", coords: next });
      },
      () => {
        setLocateError("Couldn't get your location.");
        setLocating(false);
      }
    );
  }

  async function geocodeTypedLocation() {
    const query = location.trim();
    if (!query) {
      setCoords(null);
      emit({ coords: null });
      return;
    }
    setLocating(true);
    setLocateError(null);
    try {
      const next = await geocodeAddress(query);
      if (!next) {
        setLocateError("Couldn't find that location.");
        setCoords(null);
        emit({ coords: null });
        return;
      }
      setCoords(next);
      emit({ coords: next });
    } catch {
      setLocateError("Couldn't look up that location.");
      setCoords(null);
      emit({ coords: null });
    } finally {
      setLocating(false);
    }
  }

  useEffect(() => {
    if (initialLocation) geocodeTypedLocation();
    // Only the location the page opened with; later edits geocode on blur or Enter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pct = ((radiusMi - MIN_RADIUS_MI) / (MAX_RADIUS_MI - MIN_RADIUS_MI)) * 100;

  return (
    <div className={`border-2 border-ink bg-card ${className}`}>
      <div className="flex flex-col lg:flex-row lg:items-end gap-6 p-6">
        {/* Location */}
        <div className="flex-1 min-w-0">
          <label
            htmlFor="location-radius-filter-input"
            className="block font-mono text-xs uppercase tracking-widest text-ink/50 mb-2"
          >
            Your Location
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/40" />
            <input
              id="location-radius-filter-input"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              onBlur={geocodeTypedLocation}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  geocodeTypedLocation();
                }
              }}
              placeholder="Neighborhood, city, or ZIP"
              className="h-11 w-full border border-ink/20 bg-cement/30 pl-10 pr-3 text-sm placeholder:text-ink/40 focus:outline-none focus:ring-4 focus:ring-brand/20"
            />
          </div>
        </div>

        {/* Radius */}
        <div className="lg:w-72">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-xs uppercase tracking-widest text-ink/50">Radius</span>
            <span className="font-mono text-xs uppercase tracking-widest text-brand">{radiusMi} mi</span>
          </div>
          <input
            type="range"
            min={MIN_RADIUS_MI}
            max={MAX_RADIUS_MI}
            value={radiusMi}
            onChange={(e) => {
              const next = Number(e.target.value);
              setRadiusMi(next);
              emit({ radiusMi: next });
            }}
            style={{
              background: `linear-gradient(to right, var(--color-brand) ${pct}%, var(--color-ink) ${pct}%)`,
              opacity: 1,
            }}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-none
              [&::-webkit-slider-thumb]:mt-[-6px] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none
              [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-brand [&::-webkit-slider-thumb]:cursor-pointer
              [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-card
              [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full
              [&::-moz-range-thumb]:bg-brand [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-card
              [&::-webkit-slider-runnable-track]:h-1.5 [&::-moz-range-track]:h-1.5"
          />
        </div>

        {/* Use my location */}
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="h-11 flex items-center justify-center gap-2 border-2 border-ink px-5 text-xs font-mono font-bold uppercase tracking-widest hover:bg-ink hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <LocateFixed className="size-3.5" />
          {locating ? "Locating…" : "Use My Location"}
        </button>
      </div>

      <div className="flex items-center justify-between border-t border-ink/10 px-6 py-3">
        <span className="font-mono text-xs uppercase tracking-widest text-ink/50">
          {locateError ??
            (coords
              ? `Showing ${entityLabelPlural.toLowerCase()} within ${radiusMi} mi`
              : "Set a location to filter by distance")}
        </span>
        <span className="font-mono text-xs uppercase tracking-widest text-ink/50">
          {resultCount} {entityLabel.toLowerCase()}(s) in range
        </span>
      </div>
    </div>
  );
}
