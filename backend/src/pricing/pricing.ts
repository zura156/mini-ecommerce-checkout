/** All amounts are integer cents. This module is the only place where prices are turned into totals. */
export interface PricingRules {
  shippingFlatCents: number;
  freeShippingThresholdCents: number;
}

export interface Totals {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

export function calculateLineTotal(unitPriceCents: number, quantity: number): number {
  return unitPriceCents * quantity;
}

export function calculateTotals(
  lines: readonly { lineTotalCents: number }[],
  rules: PricingRules,
): Totals {
  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const shippingCents = calculateShipping(subtotalCents, rules);
  return { subtotalCents, shippingCents, totalCents: subtotalCents + shippingCents };
}

function calculateShipping(subtotalCents: number, rules: PricingRules): number {
  // Prices are always positive, so a zero subtotal means there is nothing to ship.
  const isFree = subtotalCents === 0 || subtotalCents >= rules.freeShippingThresholdCents;
  return isFree ? 0 : rules.shippingFlatCents;
}
