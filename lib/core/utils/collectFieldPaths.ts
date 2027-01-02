import type { DeepNames } from "../types";
import { isPlainObject } from "./object";

/**
 * Recursively collects all dot-separated field paths from a nested plain object or array
 * in depth-first order, including both intermediate container paths and leaf paths.
 *
 * Non-plain objects (e.g. `Date`, `File`, class instances) and primitives are treated as
 * leaf values and are not traversed further.
 *
 * @example
 * collectFieldPaths({ user: { name: "Ada" }, tags: ["a"] });
 * // => ["user", "user.name", "tags", "tags.0"]
 *
 * @param obj - Value to traverse.
 * @param prefix - Dot-path prefix prepended to discovered keys/indices (used during recursion).
 * @param acc - Accumulator array that collected paths are pushed into and returned.
 * @returns All collected dot-separated field paths.
 */
export function collectFieldPaths<T = unknown>(
  obj: T,
  prefix = "",
  acc: DeepNames<T>[] = [],
): DeepNames<T>[] {
  if (Array.isArray(obj)) {
    for (let index = 0; index < obj.length; index++) {
      const path = prefix ? `${prefix}.${index}` : String(index);

      acc.push(path as DeepNames<T>);
      collectFieldPaths(obj[index], path, acc);
    }

    return acc;
  }

  if (!isPlainObject(obj)) return acc;

  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;

    acc.push(path);
    collectFieldPaths(value, path, acc);
  }

  return acc;
}
