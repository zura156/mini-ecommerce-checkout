import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const DATABASE_URL = 'postgres://shop:secret-password@localhost:5433/shop';

describe('loadConfig', () => {
  it('needs only the database URL', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      databaseUrl: DATABASE_URL,
      port: 3000,
      logLevel: 'info',
      pricing: { shippingFlatCents: 500, freeShippingThresholdCents: 10_000 },
    });
  });

  it('reads every variable and ignores unrelated ones', () => {
    const config = loadConfig({
      DATABASE_URL,
      PORT: '8081',
      LOG_LEVEL: 'silent',
      SHIPPING_FLAT_CENTS: '0',
      FREE_SHIPPING_THRESHOLD_CENTS: '2500',
      HOME: '/home/node',
    });
    expect(config).toEqual({
      databaseUrl: DATABASE_URL,
      port: 8081,
      logLevel: 'silent',
      pricing: { shippingFlatCents: 0, freeShippingThresholdCents: 2500 },
    });
  });

  it.each([
    ['DATABASE_URL', undefined],
    ['DATABASE_URL', 'mysql://localhost/shop'],
    ['PORT', 'http'],
    ['PORT', '70000'],
    ['LOG_LEVEL', 'loud'],
    ['SHIPPING_FLAT_CENTS', '4.99'],
    ['FREE_SHIPPING_THRESHOLD_CENTS', '-1'],
  ])('names %s when its value is %s', (name, value) => {
    expect(() => loadConfig({ DATABASE_URL, [name]: value })).toThrow(`${name}: `);
  });

  it('never repeats a value, because it could contain a password', () => {
    const load = () => loadConfig({ DATABASE_URL: 'mysql://shop:secret-password@db/shop' });
    expect(load).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining('secret-password') as string,
      }),
    );
  });
});
