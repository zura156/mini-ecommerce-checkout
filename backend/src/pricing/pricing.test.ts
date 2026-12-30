import { describe, expect, it } from 'vitest';
import { calculateLineTotal, calculateTotals, type PricingRules } from './pricing.js';

const rules: PricingRules = { shippingFlatCents: 500, freeShippingThresholdCents: 10_000 };

describe('calculateLineTotal', () => {
  it('multiplies whole cents, so there is no rounding error', () => {
    expect(calculateLineTotal(1999, 3)).toBe(5997);
  });
});

describe('calculateTotals', () => {
  it('charges nothing for an empty cart', () => {
    expect(calculateTotals([], rules)).toEqual({
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
    });
  });

  it('charges no shipping when no line has a price, because nothing can be shipped', () => {
    expect(calculateTotals([{ lineTotalCents: 0 }], rules)).toEqual({
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
    });
  });

  it('adds up the lines and the flat shipping price', () => {
    const lines = [{ lineTotalCents: 4900 }, { lineTotalCents: 2900 }];
    expect(calculateTotals(lines, rules)).toEqual({
      subtotalCents: 7800,
      shippingCents: 500,
      totalCents: 8300,
    });
  });

  it.each([
    { subtotalCents: 9_999, shippingCents: 500 },
    { subtotalCents: 10_000, shippingCents: 0 },
    { subtotalCents: 10_001, shippingCents: 0 },
  ])('charges $shippingCents shipping for a subtotal of $subtotalCents', (expected) => {
    const totals = calculateTotals([{ lineTotalCents: expected.subtotalCents }], rules);
    expect(totals).toMatchObject(expected);
  });
});
