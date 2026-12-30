import type { Queryable } from './transaction.js';

interface SeedProduct {
  sku: string;
  name: string;
  description: string;
  image: string;
  priceCents: number;
  stock: number;
}

// The mix is deliberate: plenty of stock, a few low-stock items and one sold out,
// so every availability state can be seen in the UI.
const seedProducts: readonly SeedProduct[] = [
  {
    sku: 'LMP-001',
    name: 'Arc Desk Lamp',
    description: 'Dimmable LED lamp with a weighted steel base and a warm to cool dial.',
    image: 'desk-lamp',
    priceCents: 4900,
    stock: 25,
  },
  {
    sku: 'MUG-001',
    name: 'Stoneware Mug',
    description: 'Hand-glazed 350 ml mug. Microwave and dishwasher safe.',
    image: 'mug',
    priceCents: 1450,
    stock: 120,
  },
  {
    sku: 'NTB-001',
    name: 'Dot Grid Notebook',
    description: 'A5 notebook with 160 numbered pages of 100 gsm paper that lies flat.',
    image: 'notebook',
    priceCents: 1299,
    stock: 80,
  },
  {
    sku: 'PEN-001',
    name: 'Brass Rollerball Pen',
    description: 'Solid brass body that ages with use. Takes standard refills.',
    image: 'pen',
    priceCents: 3200,
    stock: 40,
  },
  {
    sku: 'BAG-001',
    name: 'Canvas Tote',
    description: 'Heavyweight cotton canvas with an inner pocket and long handles.',
    image: 'tote',
    priceCents: 2400,
    stock: 60,
  },
  {
    sku: 'BTL-001',
    name: 'Insulated Bottle',
    description: 'Double-wall steel bottle, 500 ml. Cold for 24 hours, hot for 12.',
    image: 'bottle',
    priceCents: 2999,
    stock: 45,
  },
  {
    sku: 'CLK-001',
    name: 'Quiet Wall Clock',
    description: 'Silent sweep movement in an ash wood frame, 30 cm across.',
    image: 'clock',
    priceCents: 5600,
    stock: 3,
  },
  {
    sku: 'PLT-001',
    name: 'Terracotta Planter',
    description: 'Breathable clay pot with a matching saucer, 18 cm.',
    image: 'planter',
    priceCents: 1850,
    stock: 34,
  },
  {
    sku: 'SPK-001',
    name: 'Pocket Speaker',
    description: 'Water-resistant Bluetooth speaker with 12 hours of playback.',
    image: 'speaker',
    priceCents: 6900,
    stock: 18,
  },
  {
    sku: 'HDP-001',
    name: 'Studio Headphones',
    description: 'Closed-back headphones with a detachable cable and soft ear pads.',
    image: 'headphones',
    priceCents: 12900,
    stock: 2,
  },
  {
    sku: 'KBD-001',
    name: 'Compact Keyboard',
    description: 'Tenkeyless mechanical keyboard with hot-swappable switches.',
    image: 'keyboard',
    priceCents: 9900,
    stock: 14,
  },
  {
    sku: 'CDL-001',
    name: 'Cedar Candle',
    description: 'Soy wax candle with cedar and black pepper. Burns for about 45 hours.',
    image: 'candle',
    priceCents: 2100,
    stock: 0,
  },
  {
    sku: 'BLK-001',
    name: 'Wool Throw',
    description: 'Woven lambswool throw, 130 by 180 cm, with a fringed edge.',
    image: 'throw',
    priceCents: 8900,
    stock: 9,
  },
  {
    sku: 'CFE-001',
    name: 'Pour-over Dripper',
    description: 'Ceramic coffee dripper for one or two cups. Uses size 02 filters.',
    image: 'dripper',
    priceCents: 2650,
    stock: 27,
  },
];

/**
 * Inserts the demo catalog. For products that already exist it only refreshes texts and picture:
 * their price and stock belong to the running shop.
 */
export async function seedDatabase(db: Queryable): Promise<number> {
  const result = await db.query(
    `INSERT INTO products (sku, name, description, image_url, price_cents, stock)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::int[], $6::int[])
     ON CONFLICT (sku) DO UPDATE
       SET name = excluded.name, description = excluded.description,
           image_url = excluded.image_url, updated_at = now()`,
    [
      seedProducts.map((p) => p.sku),
      seedProducts.map((p) => p.name),
      seedProducts.map((p) => p.description),
      seedProducts.map((p) => `/images/products/${p.image}.webp`),
      seedProducts.map((p) => p.priceCents),
      seedProducts.map((p) => p.stock),
    ],
  );
  return result.rowCount ?? 0;
}
