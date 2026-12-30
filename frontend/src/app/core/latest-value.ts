import { Resource, Signal, linkedSignal } from '@angular/core';

/** The last value a resource loaded, still readable while it loads again or after it fails. */
export function latestValue<T>(resource: Resource<T | undefined>): Signal<T | undefined> {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => (resource.hasValue() ? resource.value() : undefined),
    computation: (value, previous) => value ?? previous?.value,
  }).asReadonly();
}
