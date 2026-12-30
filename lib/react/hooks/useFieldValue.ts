import { useMemo, useRef, useSyncExternalStore } from "react";
import type { DeepNames, DeepValue, FormApi, FormControl } from "../../core";

export type ValueEqualityFn<TValue> = (nextValue: TValue, prevValue: TValue) => boolean;

export type UseFieldValueProps<TFormValues, TKey extends DeepNames<TFormValues>> = {
  name: TKey;
  form: FormApi<TFormValues>;
  isEqual?: ValueEqualityFn<DeepValue<TFormValues, TKey>>;
};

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
