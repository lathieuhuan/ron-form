import { useSyncExternalStore } from "react";
import type { DeepNames, DeepValue, FormApi, FormControl } from "../../core";

export interface UseFieldValueProps<TFormValues, TKey extends DeepNames<TFormValues>> {
  name: TKey;
  form: FormApi<TFormValues>;
}

export function useFieldValue<TFormValues, TKey extends DeepNames<TFormValues>>({
  name,
  form,
}: UseFieldValueProps<TFormValues, TKey>): DeepValue<TFormValues, TKey> {
  const field = (form as FormControl<TFormValues>).getField(name);

  return useSyncExternalStore(field.subscribeValue, field.getValue, field.getValue);
}
