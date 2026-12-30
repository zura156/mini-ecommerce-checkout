const LOW_STOCK = 5;

/** What to tell the customer about stock, or null when there is plenty. */
export function availabilityLabel(stock: number): string | null {
  if (stock === 0) {
    return 'Sold out';
  }
  return stock <= LOW_STOCK ? `Only ${stock} left` : null;
}
