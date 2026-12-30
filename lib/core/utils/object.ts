import type { AnyObject, SetValueFailureReason } from "../types";

export function isObject(value: unknown): value is AnyObject {
  return typeof value === "object" && value !== null;
}

export function isPlainObject(value: unknown): value is AnyObject {
  if (!isObject(value)) {
    return false;
  }

  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function isShallowEqual(a: object, b: object) {
  if (!isObject(a) || !isObject(b)) {
    return false;
  }

  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);

  if (aKeys.length !== bKeys.length) {
    return false;
  }

  return aKeys.every((key) => a[key] === b[key]);
}

export function get(obj: unknown, path: string, defaultValue: any = undefined) {
  const segments = path.split(".");
  let current = obj;

  for (let i = 0; i < segments.length; i++) {
    if (!isObject(current)) {
      return defaultValue;
    }

    current = current[segments[i]];
  }

  return current;
}

const indexRegex = /^\d+$/;

export type SetResult =
  | { ok: true }
  | {
      ok: false;
      reason: SetValueFailureReason;
      segment?: string;
      cause?: unknown;
    };

export function set(obj: Record<string, unknown>, path: string, value: unknown): SetResult {
  if (obj == null) {
    return { ok: false, reason: "NULL_ROOT" };
  }

  let currentSegment: string | undefined;

  try {
    const keys = path.split(".");
    let parent: Record<string, unknown> = obj;
    let current: unknown = obj;

    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];

      if (current == null) {
        const prevKey = keys[i - 1];
        currentSegment = prevKey;

        parent[prevKey] = indexRegex.test(key) ? [] : {};
        current = parent[prevKey];
      }

      if (!isObject(current)) {
        return {
          ok: false,
          reason: "NON_OBJECT_SEGMENT",
          segment: i > 0 ? keys[i - 1] : undefined,
        };
      }

      currentSegment = key;

      if (i === keys.length - 1) {
        current[key] = value;
      } else {
        parent = current;
        current = current[key];
      }
    }

    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      reason: "WRITE_ERROR",
      segment: currentSegment,
      cause: e,
    };
  }
}

type UpdateReturn<T extends object> = {
  success: boolean;
  result: T;
};

/** Only update if value(s) are different, compared by Object.is */
export function update<T extends object>(obj: T, key: keyof T, value: T[keyof T]): UpdateReturn<T>;
export function update<T extends object>(obj: T, data: Partial<T>): UpdateReturn<T>;
export function update<T extends object>(
  obj: T,
  keyOrData: keyof T | Partial<T>,
  value?: T[keyof T],
): UpdateReturn<T> {
  let success = false;

  if (isObject(keyOrData)) {
    for (const key in keyOrData) {
      if (!Object.is(keyOrData[key], obj[key])) {
        obj = {
          ...obj,
          ...keyOrData,
        };

        success = true;
        break;
      }
    }

    return { success, result: obj };
  }

  if (!Object.is(value, obj[keyOrData])) {
    obj = {
      ...obj,
      [keyOrData]: value,
    };

    success = true;
  }

  return { success, result: obj };
}

export function keys<T extends object>(obj: T) {
  return Object.keys(obj) as (keyof T)[];
}

export function entries<T extends object>(obj: T) {
  return Object.entries(obj) as [keyof T, T[keyof T]][];
}
