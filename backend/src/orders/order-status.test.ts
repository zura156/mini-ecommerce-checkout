import { describe, expect, it } from 'vitest';
import { canTransition, orderStatuses } from './order-status.js';

const allowed = new Set([
  'PENDING -> CONFIRMED',
  'PENDING -> CANCELLED',
  'CONFIRMED -> SHIPPED',
  'CONFIRMED -> CANCELLED',
  'SHIPPED -> DELIVERED',
]);

const everyPair = orderStatuses.flatMap((from) =>
  orderStatuses.map((to) => ({ from, to, expected: allowed.has(`${from} -> ${to}`) })),
);

describe('canTransition', () => {
  it.each(everyPair)('$from -> $to is $expected', ({ from, to, expected }) => {
    expect(canTransition(from, to)).toBe(expected);
  });
});
