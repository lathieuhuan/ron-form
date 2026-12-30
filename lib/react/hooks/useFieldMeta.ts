import { useSyncExternalStore } from "react";
import type { DeepNames, FieldMeta, FormApi, FormControl } from "../../core";

export type UseFieldMetaProps<TFormValues, TKey extends DeepNames<TFormValues>> = {
  name: TKey;
  form: FormApi<TFormValues>;
};

export function useFieldMeta<TFormValues, TKey extends DeepNames<TFormValues>>({
  name,
  form,
}: UseFieldMetaProps<TFormValues, TKey>): FieldMeta<TFormValues> {
  const field = (form as FormControl<TFormValues>).getField(name);

  return useSyncExternalStore(field.subscribeMeta, field.getMeta, field.getMeta);
}
