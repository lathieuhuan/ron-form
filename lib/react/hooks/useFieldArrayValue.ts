import { type DependencyList, useEffect, useState } from "react";
import type { DeepItemValue, DeepNames, FormApi, FormControl } from "../../core";

export type CompareFunction<TFormValues, TKey extends DeepNames<TFormValues>> = (
  newItem: DeepItemValue<TFormValues, TKey>,
  oldItem: DeepItemValue<TFormValues, TKey>,
  index: number,
  newValue: DeepItemValue<TFormValues, TKey>[],
  oldValue: DeepItemValue<TFormValues, TKey>[],
) => boolean;

const defaultCompare: CompareFunction<any, any> = (newItem, oldItem) => newItem === oldItem;

export interface UseFieldArrayValueProps<TFormValues, TKey extends DeepNames<TFormValues>> {
  name: TKey;
  form: FormApi<TFormValues>;
  compare?: CompareFunction<TFormValues, TKey>;
  deps?: DependencyList;
}

export function useFieldArrayValue<TFormValues, TKey extends DeepNames<TFormValues>>({
  name,
  form,
  compare = defaultCompare,
  deps = [],
}: UseFieldArrayValueProps<TFormValues, TKey>) {
  const [value, setValue] = useState(() => form.getFieldValue(name));

  // biome-ignore lint/correctness/useExhaustiveDependencies: ignore
  useEffect(() => {
    return (form as FormControl<TFormValues>).subscribeFieldValue(name, (data) => {
      const { value, oldValue } = data;

      if (!Array.isArray(value) || !Array.isArray(oldValue)) {
        setValue(value);
        return;
      }

      if (
        value.length !== oldValue.length ||
        value.some((item, index) => !compare(item, oldValue[index], index, value, oldValue))
      ) {
        setValue(value);
      }
    });
  }, [form, name, ...deps]);

  return value;
}
