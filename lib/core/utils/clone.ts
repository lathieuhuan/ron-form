import { isPlainObject } from "./object";

function cloneInternal<T>(value: T, seen?: WeakMap<object, unknown>): T {
  if (Array.isArray(value)) {
    const map = seen ?? new WeakMap<object, unknown>();
    const existing = map.get(value);

    if (existing !== undefined) {
      return existing as T;
    }

    const result: unknown[] = new Array(value.length);
    map.set(value, result);

    for (let i = 0; i < value.length; i++) {
      result[i] = cloneInternal(value[i], map);
    }

    return result as T;
  }

  if (isPlainObject(value)) {
    const map = seen ?? new WeakMap<object, unknown>();
    const existing = map.get(value);

    if (existing !== undefined) {
      return existing as T;
    }

    const result: Record<string, unknown> =
      Object.getPrototypeOf(value) === null ? Object.create(null) : {};

    map.set(value, result);

    for (const key of Object.keys(value)) {
      result[key] = cloneInternal(value[key], map);
    }

    return result as T;
  }

  return value;
}

export function clone<T>(value: T): T {
  return cloneInternal(value);
}
