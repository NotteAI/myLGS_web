"use client";

import { useId, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Calculator, ExternalLink, TriangleAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { AmmoType } from "@/lib/concierge";
import { useOnlinePrices, type OnlinePrice } from "@/lib/online-prices";
import type { PlatformExample } from "@/lib/platform-examples";
import {
  AMMO_CHECK_WITHOUT_RECORD,
  AMMO_CHECK_WITH_RECORD,
  BASE_SALES_TAX_PERCENT,
  GUN_STATE_FEES,
  estimateCost,
  parseAmount,
  type Cost,
} from "@/lib/purchase-cost";
import { supabase } from "@/lib/supabase/browser";

const ROUND_COUNTS = [50, 200, 1000];

const inputClass =
  "mt-1 h-11 w-full border-2 border-ink/30 bg-card px-3 text-base focus:border-ink focus:outline-none";

interface ListedGun {
  product_id: number;
  store_id: number;
  store_name: string;
  name: string;
  price: number;
  inventory_count: number;
  ffl_required: boolean;
}

const EMPTY_PRICES = { local: "", online: "", shipping: "", shopFee: "" };
type Prices = typeof EMPTY_PRICES;

/** Compares the full California cost of buying locally and online, for a gun or its ammo. */
export function CostCompareDialog({
  stockTerm,
  ammo,
  examples,
}: {
  stockTerm: string;
  ammo: AmmoType[];
  /** Models that may have online prices to choose from. */
  examples: PlatformExample[];
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"gun" | "ammo">("gun");
  const [prices, setPrices] = useState({ gun: EMPTY_PRICES, ammo: EMPTY_PRICES });
  const [listedKey, setListedKey] = useState("");
  const [onlineKey, setOnlineKey] = useState("");
  const [rounds, setRounds] = useState(200);
  const [hasRecord, setHasRecord] = useState(false);
  const [taxText, setTaxText] = useState(String(BASE_SALES_TAX_PERCENT));

  const listed = useQuery({
    queryKey: ["listed-guns", stockTerm],
    enabled: open,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_inventory_filtered", {
        p_store_id: null,
        p_page_num: 1,
        p_page_size: 60,
        p_in_stock_only: true,
        p_search: stockTerm,
        p_filters: [],
      });
      if (error) throw error;
      return (data as { data: ListedGun[] }).data.filter(
        (g) => g.ffl_required && g.inventory_count > 0 && g.price > 0
      );
    },
  });
  const listedGuns = listed.data ?? [];
  const keyOf = (g: ListedGun) => `${g.store_id}-${g.product_id}`;

  const { data: onlinePrices = [] } = useOnlinePrices(open);
  // Models with a legal problem go last, and show their warning when chosen.
  const pricedModels = examples
    .map((e) => ({ ...e, prices: onlinePrices.filter((p) => p.example_id === e.id) }))
    .filter((e) => e.prices.length > 0)
    .sort((a, b) => Number(!!a.legal_note) - Number(!!b.legal_note));
  const chosenModel = pricedModels.find((e) => String(e.id) === onlineKey);

  const isGun = mode === "gun";
  const current = prices[mode];
  const setPrice = (field: keyof Prices, value: string) =>
    setPrices((p) => ({ ...p, [mode]: { ...p[mode], [field]: value } }));

  const units = isGun ? 1 : rounds;
  const stateFees = isGun
    ? GUN_STATE_FEES
    : hasRecord
      ? AMMO_CHECK_WITH_RECORD
      : AMMO_CHECK_WITHOUT_RECORD;
  const typedTax = parseAmount(taxText);
  const salesTaxPercent = typedTax !== null && typedTax <= 20 ? typedTax : null;
  const shipping = parseAmount(current.shipping);
  const shopFee = parseAmount(current.shopFee);

  function costOf(priceText: string, extras: { shipping?: number; shopFee?: number } = {}) {
    const price = parseAmount(priceText);
    if (!price || salesTaxPercent === null) return null;
    return estimateCost({ price: price * units, stateFees, salesTaxPercent, ...extras });
  }
  const local = costOf(current.local);
  const online = costOf(current.online, {
    shipping: shipping ?? undefined,
    shopFee: shopFee ?? undefined,
  });

  const feeName = isGun ? "transfer fee" : "receiving fee";
  const priceLabel = isGun ? "Price" : "Price per round";
  const stateFeesLabel = isGun ? "State fees" : "Ammo background check";

  let verdict = "Enter both prices to compare them.";
  if (local && online) {
    const difference = Math.round(online.total - local.total);
    verdict =
      difference === 0
        ? "Both cost about the same."
        : `${difference > 0 ? "Buying locally" : "Buying online"} costs about ${money(Math.abs(difference), 0)} less.`;
    if (isGun && chosenModel?.legal_note) {
      verdict = "The online price is for reference only. See the legal note above it.";
    } else if (shopFee === null) {
      verdict += ` That’s before the shop’s ${feeName}, so ask for it first.`;
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="inline-flex min-h-11 cursor-pointer items-center gap-2 px-1 text-left text-sm font-semibold underline underline-offset-4 hover:text-[#a83c08]">
        <Calculator className="size-4 shrink-0" aria-hidden />
        Compare local and online cost
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] gap-5 overflow-y-auto border-2 border-ink bg-card p-5 sm:max-w-3xl sm:rounded-none">
        <div className="pr-8">
          <DialogTitle className="text-xl font-bold leading-tight">
            What you’d really pay in California
          </DialogTitle>
          <DialogDescription className="mt-1 text-[15px]">
            Taxes and fees can cancel out a lower online price. Online orders also have to go
            through a licensed shop.
          </DialogDescription>
        </div>

        {ammo.length > 0 && (
          <Choices
            label="What to price"
            options={[
              { value: "gun", label: "The gun" },
              { value: "ammo", label: "Practice ammo" },
            ]}
            value={mode}
            onChange={setMode}
          />
        )}

        {!isGun && (
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-sm font-semibold">How many rounds?</p>
              <Choices
                label="How many rounds"
                options={ROUND_COUNTS.map((n) => ({ value: n, label: n.toLocaleString("en-US") }))}
                value={rounds}
                onChange={setRounds}
              />
            </div>
            <p className="text-sm">
              Look up online prices on AmmoSeek:{" "}
              {ammo.map((a, i) => (
                <span key={a.ammoSeekSlug}>
                  {i > 0 && ", "}
                  <a
                    href={`https://ammoseek.com/ammo/${a.ammoSeekSlug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline underline-offset-4 hover:text-[#a83c08]"
                  >
                    {a.label}
                    <ExternalLink className="size-3.5" aria-hidden />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </span>
              ))}
              . Only buy the ammo marked on your gun.
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Side
            title="Local shop"
            highlighted
            cost={local}
            units={units}
            stateFees={stateFees}
            stateFeesLabel={stateFeesLabel}
          >
            {isGun && listedGuns.length > 0 && (
              <SelectField
                label="Listed by local shops"
                value={listedKey}
                onChange={(key) => {
                  setListedKey(key);
                  const gun = listedGuns.find((g) => keyOf(g) === key);
                  if (gun) setPrice("local", gun.price.toFixed(2));
                }}
                options={listedGuns.map((g) => ({
                  value: keyOf(g),
                  label: `${g.name}, ${money(g.price)} (${g.store_name})`,
                }))}
              />
            )}
            <AmountField
              label={priceLabel}
              hint={isGun ? undefined : "Box price divided by the rounds in it"}
              value={current.local}
              onChange={(v) => {
                setPrice("local", v);
                if (isGun) setListedKey("");
              }}
            />
          </Side>
          <Side
            title="Online retailer"
            cost={online}
            units={units}
            stateFees={stateFees}
            stateFeesLabel={stateFeesLabel}
            shipping={shipping}
            shopFee={shopFee}
            shopFeeLabel={`Shop’s ${feeName}`}
          >
            {isGun && pricedModels.length > 0 && (
              <SelectField
                label="Prices we checked"
                value={onlineKey}
                onChange={(key) => {
                  setOnlineKey(key);
                  const model = pricedModels.find((e) => String(e.id) === key);
                  if (model) setPrice("online", model.prices[0].price.toFixed(2));
                }}
                options={pricedModels.map((e) => ({
                  value: String(e.id),
                  label: `${e.name}, ${e.prices.length > 1 ? "from " : ""}${money(e.prices[0].price)}${
                    e.legal_label ? ` (${e.legal_label})` : ""
                  }`,
                }))}
              />
            )}
            {isGun && chosenModel?.legal_note && (
              <p
                role="status"
                className="flex gap-2 border-2 border-destructive bg-destructive/5 p-3 text-sm"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                {chosenModel.legal_note}
              </p>
            )}
            {isGun && chosenModel && <RetailerPrices prices={chosenModel.prices} />}
            <AmountField
              label={priceLabel}
              value={current.online}
              onChange={(v) => {
                setPrice("online", v);
                if (isGun) setOnlineKey("");
              }}
            />
            <div className="grid grid-cols-2 gap-3">
              <AmountField
                label="Shipping"
                value={current.shipping}
                onChange={(v) => setPrice("shipping", v)}
              />
              <AmountField
                label={isGun ? "Transfer fee" : "Receiving fee"}
                value={current.shopFee}
                onChange={(v) => setPrice("shopFee", v)}
              />
            </div>
          </Side>
        </div>

        <p aria-live="polite" className="bg-brand/15 p-3 font-semibold">
          {verdict}
        </p>

        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <div className="w-40">
            <AmountField
              label="Sales tax rate (%)"
              value={taxText}
              onChange={setTaxText}
              error={salesTaxPercent === null ? "Enter a rate from 0 to 20" : undefined}
            />
          </div>
          {!isGun && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={hasRecord}
                onChange={(e) => setHasRecord(e.target.checked)}
                className="size-5 accent-[#a83c08]"
              />
              I already have a gun recorded in California
            </label>
          )}
        </div>

        <p className="text-sm text-muted-foreground">
          This is an estimate, so ask the shop for the final total. California sales tax starts at{" "}
          {BASE_SALES_TAX_PERCENT}%, and many cities add more.{" "}
          {isGun
            ? "A Firearm Safety Certificate, a lock or a safe may cost extra."
            : "The background check costs less once a gun is recorded to you."}
        </p>
      </DialogContent>
    </Dialog>
  );
}

function Side({
  title,
  highlighted = false,
  cost,
  units,
  stateFees,
  stateFeesLabel,
  shipping,
  shopFee,
  shopFeeLabel,
  children,
}: {
  title: string;
  highlighted?: boolean;
  cost: Cost | null;
  units: number;
  stateFees: number;
  stateFeesLabel: string;
  shipping?: number | null;
  shopFee?: number | null;
  shopFeeLabel?: string;
  children: ReactNode;
}) {
  const lines: [string, number][] = cost
    ? [
        ["State gun and ammo tax (11%)", cost.excise],
        ["Sales tax", cost.salesTax],
        [stateFeesLabel, stateFees],
      ]
    : [];
  if (cost && shipping) lines.push(["Shipping", shipping]);
  if (cost && shopFee && shopFeeLabel) lines.push([shopFeeLabel, shopFee]);
  // The rest of the total is the price of the goods.
  const goods = cost ? cost.total - lines.reduce((sum, [, amount]) => sum + amount, 0) : 0;

  return (
    <section
      aria-label={title}
      className={`min-w-0 space-y-3 border-2 p-4 ${highlighted ? "border-brand" : "border-ink/20"}`}
    >
      <h3 className="font-semibold">{title}</h3>
      {children}
      {cost && (
        <div>
          <p className="text-2xl font-semibold tabular-nums">About {money(cost.total, 0)}</p>
          <p className="text-sm text-muted-foreground">
            estimated total{units > 1 && `, ${money(cost.total / units)} a round`}
          </p>
          <dl className="mt-3 text-sm">
            {([["Price", goods], ...lines] as [string, number][]).map(([label, amount]) => (
              <div key={label} className="flex justify-between gap-3 border-t border-ink/10 py-1">
                <dt>{label}</dt>
                <dd className="tabular-nums">{money(amount)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

function RetailerPrices({ prices }: { prices: OnlinePrice[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {prices.map((p) => (
        <li key={p.id} className="flex flex-wrap justify-between gap-x-3">
          <a
            href={p.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold underline underline-offset-4 hover:text-[#a83c08]"
          >
            {p.retailer}
            <ExternalLink className="size-3.5" aria-hidden />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <span className="tabular-nums">
            {money(p.price)}
            <span className="text-muted-foreground">, checked {shortDate(p.checked_on)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 cursor-pointer border-2 px-4 text-sm font-medium transition-colors ${
            o.value === value ? "border-ink bg-ink text-white" : "border-ink/30 bg-card hover:border-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function AmountField({
  label,
  hint,
  error,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  error?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const message = error ?? (value && parseAmount(value) === null ? "Enter a number" : undefined);
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={!!message}
        aria-describedby={message || hint ? `${id}-note` : undefined}
        className={inputClass}
      />
      {(message || hint) && (
        <p
          id={`${id}-note`}
          className={`mt-1 text-xs ${message ? "text-destructive" : "text-muted-foreground"}`}
        >
          {message ?? hint}
        </p>
      )}
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        <option value="">Choose one, or type a price</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** "2026-12-28" -> "Dec 28" */
function shortDate(isoDate: string) {
  return new Date(`${isoDate}T00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function money(amount: number, decimals = 2) {
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
