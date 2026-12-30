import { SchemaPath, email, required, schema, validate } from '@angular/forms/signals';
import { CUSTOMER_LIMITS, Customer } from '../../core/api/contract';

/** The customer rules of the API, checked before sending. The server checks them again. */
export const customerSchema = schema<Customer>((customer) => {
  required(customer.name, { message: 'Enter your name.' });
  trimmedLength(customer.name, CUSTOMER_LIMITS.name, {
    tooShort: 'Enter your name.',
    tooLong: `Use at most ${CUSTOMER_LIMITS.name.max} characters.`,
  });

  required(customer.email, { message: 'Enter your email address.' });
  email(customer.email, { message: 'Enter an email address like name@example.com.' });

  required(customer.address, { message: 'Enter your delivery address.' });
  trimmedLength(customer.address, CUSTOMER_LIMITS.address, {
    tooShort: `Enter the full address, at least ${CUSTOMER_LIMITS.address.min} characters.`,
    tooLong: `Use at most ${CUSTOMER_LIMITS.address.max} characters.`,
  });
});

/** Like the API, measures the text without the spaces around it. */
function trimmedLength(
  path: SchemaPath<string>,
  limits: { min: number; max: number },
  messages: { tooShort: string; tooLong: string },
): void {
  validate(path, ({ value }) => {
    const { length } = value().trim();
    if (length < limits.min) {
      return { kind: 'tooShort', message: messages.tooShort };
    }
    return length > limits.max ? { kind: 'tooLong', message: messages.tooLong } : null;
  });
}
