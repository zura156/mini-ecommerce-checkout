import { Service } from '@angular/core';
import { randomUuid } from './random-uuid';

const STORAGE_KEY = 'ledge.idempotency-key';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * The `Idempotency-Key` of the checkout in progress. It stays the same until an order exists,
 * whatever the customer edits and even after a reload. When the response to an order is lost,
 * trying again therefore finds that order instead of creating a second one.
 */
@Service()
export class IdempotencyKey {
  private key = loadKey();

  current(): string {
    if (this.key === null) {
      this.key = randomUuid();
      saveKey(this.key);
    }
    return this.key;
  }

  /** Call once an order exists, so that the next checkout can create another one. */
  reset(): void {
    this.key = null;
    saveKey(null);
  }
}

// Session storage and not local storage: two tabs are two checkouts.
function loadKey(): string | null {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    return stored !== null && UUID.test(stored) ? stored : null;
  } catch {
    // Storage can be blocked by the browser. The key then lives as long as the page.
    return null;
  }
}

function saveKey(key: string | null): void {
  try {
    if (key === null) {
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, key);
    }
  } catch {
    // Same as above.
  }
}
