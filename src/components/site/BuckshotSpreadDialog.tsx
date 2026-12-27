import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/** Pellet positions within the pattern, as fractions of its radius. */
const PELLETS = [
  [-0.94, -0.34],
  [0.94, 0.34],
  [0.1, -0.72],
  [-0.42, 0.62],
  [0.38, 0.7],
  [0.55, -0.4],
  [-0.3, -0.22],
  [0.12, 0.12],
  [-0.62, 0.16],
];
const DISTANCES_YD = [5, 10, 15, 25];
const DEFENSIVE_MAX_YD = 10;

/** Shows how little buckshot spreads up close, using the one-inch-per-yard rule of thumb. */
export function BuckshotSpreadDialog({ trigger }: { trigger: ReactNode }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        // Focusing the close button, which comes last, would open small screens scrolled down.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus({ preventScroll: true });
        }}
        className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto border-2 border-ink bg-card p-5 outline-none sm:max-w-3xl sm:rounded-none"
      >
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="text-xl font-bold leading-tight">
            A shotgun still has to be aimed
          </DialogTitle>
          <DialogDescription className="text-[15px] text-ink/80">
            12-gauge 00 buckshot spreads about 1 inch for every yard it travels. At 10 yards and in,
            that’s a group about the size of a sheet of paper, or smaller.
          </DialogDescription>
        </DialogHeader>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {DISTANCES_YD.map((yards) => {
            const defensive = yards <= DEFENSIVE_MAX_YD;
            const radius = yards / 2; // One inch of spread per yard; the drawing is in inches.
            return (
              <li
                key={yards}
                className={`border-2 pb-3 text-center ${defensive ? "border-brand" : "border-ink/20"}`}
              >
                <p
                  className={`px-1 py-1.5 text-xs font-semibold ${
                    defensive ? "bg-brand/15 text-[#8f3209]" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {defensive ? "Defensive distance" : "Farther out"}
                </p>
                <svg viewBox="-15 -15 30 30" className="block w-full" aria-hidden>
                  <rect
                    x={-4.25}
                    y={-5.5}
                    width={8.5}
                    height={11}
                    strokeWidth={0.2}
                    className="fill-muted stroke-ink/50"
                  />
                  <circle
                    r={radius}
                    fill="none"
                    strokeWidth={0.22}
                    strokeDasharray="0.8 0.6"
                    className="stroke-brand"
                  />
                  {PELLETS.map(([x, y]) => (
                    <circle key={`${x},${y}`} cx={x * radius} cy={y * radius} r={0.45} className="fill-ink" />
                  ))}
                </svg>
                <p className="font-semibold">{yards} yards</p>
                <p className="text-sm">About {yards} in. wide</p>
              </li>
            );
          })}
        </ul>
        <p className="text-sm text-muted-foreground">
          Gray outline: a letter-size sheet of paper, at the same scale. Pellets are drawn larger than
          life. One inch per yard is a rule of thumb. Actual spread varies by gun and load, and some
          loads stay much tighter.
        </p>
      </DialogContent>
    </Dialog>
  );
}
