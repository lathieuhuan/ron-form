import { useMemo, useRef, useSyncExternalStore } from "react";
import type { DeepNames, DeepValue, FormApi, FormControl } from "../../core";

export type ValueEqualityFn<TValue> = (nextValue: TValue, prevValue: TValue) => boolean;

export type UseFieldValueProps<TFormValues, TKey extends DeepNames<TFormValues>> = {
  name: TKey;
  form: FormApi<TFormValues>;
  isEqual?: ValueEqualityFn<DeepValue<TFormValues, TKey>>;
};

/**
 * Subscribes to the value of a single field path.
 *
 * For array fields, this re-renders only on structural array changes
 * (`insert`, `remove`, `move`, `swap`, whole-array/ancestor `setFieldValue`, and `reset`),
 * not on individual item or nested item-field updates (e.g. `items.0` or `items.0.name`).
 */
export function useFieldValue<TFormValues, TKey extends DeepNames<TFormValues>>({
  name,
  form,
  isEqual,
}: UseFieldValueProps<TFormValues, TKey>): DeepValue<TFormValues, TKey> {
  const field = (form as FormControl<TFormValues>).getField(name);
  const isEqualRef = useRef(isEqual);
  isEqualRef.current = isEqual;

  const getSnapshot = useMemo(() => {
    let hasSnapshot = false;
    let snapshot: DeepValue<TFormValues, TKey>;

    return (): DeepValue<TFormValues, TKey> => {
      const nextValue = field.getValue();

      if (hasSnapshot) {
        if (Object.is(nextValue, snapshot)) {
          return snapshot;
        }

        if (isEqualRef.current?.(nextValue, snapshot)) {
          return snapshot;
        }
      }

      hasSnapshot = true;
      snapshot = nextValue;

      return snapshot;
    };
  }, [field]);

  return useSyncExternalStore(field.subscribeValue, getSnapshot, getSnapshot);
}
