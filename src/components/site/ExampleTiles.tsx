"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ImageIcon, TriangleAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { PlatformExample } from "@/lib/platform-examples";

const arrowButton =
  "flex size-11 cursor-pointer items-center justify-center border-2 border-ink transition-colors hover:bg-ink hover:text-white";

/** Example models as tiles. Each opens a dialog with its photo and write-up. */
export function ExampleTiles({
  examples,
  renderShopLink,
}: {
  examples: PlatformExample[];
  renderShopLink: (searchTerm: string) => ReactNode;
}) {
  return (
    <div>
      <p className="text-sm font-semibold">
        {examples.length > 1 ? "Examples" : "Example"}
        <span className="font-normal text-muted-foreground"> (tap for details)</span>
      </p>
      <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))]">
        {examples.map((example, i) => (
          <li key={example.id}>
            <ExampleDialog examples={examples} startIndex={i} renderShopLink={renderShopLink} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExampleDialog({
  examples,
  startIndex,
  renderShopLink,
}: {
  examples: PlatformExample[];
  startIndex: number;
  renderShopLink: (searchTerm: string) => ReactNode;
}) {
  const [index, setIndex] = useState(startIndex);
  const tile = examples[startIndex];
  const shown = examples[index] ?? tile;
  const step = (by: number) => setIndex((i) => (i + by + examples.length) % examples.length);

  return (
    <Dialog onOpenChange={(open) => open && setIndex(startIndex)}>
      <DialogTrigger className="flex h-full w-full cursor-pointer flex-col border-2 border-ink/20 bg-card text-left transition-colors hover:border-ink">
        <Photo example={tile} decorative />
        <span className="p-2.5 text-sm font-semibold leading-snug">
          {tile.name}
          {tile.legal_label && (
            <span className="mt-0.5 block text-xs font-normal text-destructive">
              {tile.legal_label}
            </span>
          )}
        </span>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-2 border-ink bg-card p-5 sm:max-w-3xl sm:rounded-none">
        {examples.length > 1 && (
          <div className="flex items-center gap-2 pr-8">
            <p aria-live="polite" className="mr-auto text-sm text-muted-foreground">
              Example {index + 1} of {examples.length}
            </p>
            <button type="button" aria-label="Previous example" onClick={() => step(-1)} className={arrowButton}>
              <ArrowLeft className="size-5" aria-hidden />
            </button>
            <button type="button" aria-label="Next example" onClick={() => step(1)} className={arrowButton}>
              <ArrowRight className="size-5" aria-hidden />
            </button>
          </div>
        )}
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <Photo example={shown} />
            {shown.image_url && shown.image_credit && (
              <p className="mt-1.5 text-xs text-muted-foreground">Photo: {shown.image_credit}</p>
            )}
          </div>
          <div className="space-y-4">
            <div>
              <DialogTitle className="text-xl font-bold leading-tight">{shown.name}</DialogTitle>
              <DialogDescription className="mt-1 text-[15px] text-[#a83c08]">
                {shown.tagline}
              </DialogDescription>
            </div>
            {shown.legal_note && (
              <p className="flex gap-2 border-2 border-destructive bg-destructive/5 p-3 text-sm">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                {shown.legal_note}
              </p>
            )}
            <div>
              <h3 className="text-sm font-semibold">Why it’s a good pick</h3>
              <p className="mt-0.5 text-[15px]">{shown.why_good}</p>
            </div>
            <div>
              <h3 className="text-sm font-semibold">Good to know</h3>
              <p className="mt-0.5 text-[15px]">{shown.good_to_know}</p>
            </div>
            {!shown.legal_note && renderShopLink(shown.search_term ?? shown.name)}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** `decorative` is for tiles, where the name is right below the photo. */
function Photo({ example, decorative = false }: { example: PlatformExample; decorative?: boolean }) {
  return (
    <span className="grid aspect-[4/3] w-full place-items-center overflow-hidden bg-muted">
      {example.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={example.image_url}
          alt={decorative ? "" : example.name}
          loading="lazy"
          className="size-full object-contain"
        />
      ) : (
        <span className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
          <ImageIcon className="size-6" aria-hidden />
          {!decorative && "Photo coming soon"}
        </span>
      )}
    </span>
  );
}
