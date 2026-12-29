/**
 * Estimated cost of buying in California, with taxes and state fees.
 * Rates checked December 2026.
 */

/** Firearm and ammunition excise tax (Rev. & Tax. Code 36011). */
export const EXCISE_RATE = 0.11;
/** Lowest sales tax rate in California. Many cities and counties add to it. */
export const BASE_SALES_TAX_PERCENT = 7.25;
/** State fees on a gun purchase, including the background check. */
export const GUN_STATE_FEES = 37.19;
/** Ammo background check, when the buyer's ID matches a gun already recorded to them. */
export const AMMO_CHECK_WITH_RECORD = 5;
/** Ammo background check for everyone else. */
export const AMMO_CHECK_WITHOUT_RECORD = 19;

export interface CostInput {
  price: number;
  /** What the local shop charges to receive an online order. */
  shopFee?: number;
  shipping?: number;
  stateFees: number;
  salesTaxPercent: number;
}

export interface Cost {
  excise: number;
  salesTax: number;
  total: number;
}

/**
 * Both taxes apply to the price plus the shop's own fee, but not to state fees or to each
 * other (CDTFA tax guide for sellers of firearm and ammunition products).
 */
export function estimateCost({
  price,
  shopFee = 0,
  shipping = 0,
  stateFees,
  salesTaxPercent,
}: CostInput): Cost {
  const taxable = price + shopFee;
  const excise = taxable * EXCISE_RATE;
  const salesTax = taxable * (salesTaxPercent / 100);
  return { excise, salesTax, total: taxable + excise + salesTax + shipping + stateFees };
}

/** Reads an amount someone typed, such as "$1,299.50". Null when it's empty or not a number. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  return /^(\d+\.?\d*|\.\d+)$/.test(cleaned) ? Number(cleaned) : null;
}
