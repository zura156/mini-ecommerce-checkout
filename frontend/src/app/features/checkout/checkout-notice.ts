import { ApiError } from '../../core/api/api-error';
import { QuoteLine } from '../../core/api/contract';
import { formatMoney } from '../../shared/money.pipe';

export interface CheckoutNotice {
  title: string;
  details: string[];
  /** An order that already exists and that the customer should look at first. */
  orderId?: string;
}

/** Turns a refused or failed order into what happened and what to do next. */
export function describeOrderFailure(
  { failure }: ApiError,
  lines: readonly QuoteLine[],
): CheckoutNotice {
  const nameOf = (productId: number) =>
    lines.find((line) => line.productId === productId)?.product?.name ?? 'One of the products';

  switch (failure.code) {
    case 'INSUFFICIENT_STOCK':
      return {
        title: 'Your order was not placed: stock changed while you were checking out.',
        details: failure.details.items.map(({ productId, requested, available }) =>
          available === 0
            ? `${nameOf(productId)} is sold out.`
            : `${nameOf(productId)}: you want ${requested}, only ${available} left.`,
        ),
      };
    case 'PRODUCT_UNAVAILABLE':
      return {
        title: 'Your order was not placed: a product is no longer sold.',
        details: failure.details.productIds.map((id) => `${nameOf(id)} is no longer available.`),
      };
    case 'PRICE_CHANGED': {
      const { expectedTotalCents, actualTotalCents } = failure.details;
      return {
        title: `Your order was not placed: the total changed from ${formatMoney(expectedTotalCents)} to ${formatMoney(actualTotalCents)}.`,
        details: ['Check the new total, then place the order again.'],
      };
    }
    case 'VALIDATION_ERROR':
      return {
        title: 'Your order was not placed: some details were not accepted.',
        details: failure.details.issues.map((issue) => issue.message),
      };
    case 'IDEMPOTENCY_KEY_REUSED':
      return {
        title: 'You already have an order from your earlier try.',
        details: [
          'It was placed with the details you entered then, and nothing new was ordered now.',
          'Place the order again only if you want a second one.',
        ],
        orderId: failure.details.orderId,
      };
    case 'UNREACHABLE':
    case 'INTERNAL_ERROR':
      return {
        title: 'We could not confirm your order.',
        details: ['Place the order again. If the first try did go through, you will not get two.'],
      };
    default:
      return {
        title: 'Your order was not placed.',
        details: ['Place the order again.'],
      };
  }
}
