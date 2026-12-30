import type { Updater } from "../types";
import { update } from "./object";

const isUpdateFn = <T, K = T>(updater: Updater<T, K>): updater is (prev: T) => K => {
  return typeof updater === "function";
};

/**
 * Only use with plain objects.
 */
export function newPatcher<T extends object>(obj: T) {
  let _current = obj;

  return {
    get current() {
      return _current;
    },
    get updated() {
      return _current !== obj;
    },
    set<K extends keyof T>(key: K, updater: Updater<T[K]>): boolean {
      const value = isUpdateFn(updater) ? updater(_current[key]) : updater;
      const { success, result } = update(_current, key, value);

      _current = result;
      return success;
    },
    patch(data: Partial<T>): boolean {
      const { success, result } = update(_current, data);

      _current = result;
      return success;
    },
  };
}
