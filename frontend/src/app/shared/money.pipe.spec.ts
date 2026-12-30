import { MoneyPipe } from './money.pipe';

describe('MoneyPipe', () => {
  it.each([
    [0, '$0.00'],
    [5, '$0.05'],
    [1999, '$19.99'],
    [123456789, '$1,234,567.89'],
  ])('formats %i cents as %s', (cents, expected) => {
    expect(new MoneyPipe().transform(cents)).toBe(expected);
  });
});
