import { useSyncExternalStore } from "react";
import type { DeepNames, FormControl } from "../../core";
import type { UseFormFieldProps } from "../createContexts";
import type { ReactFieldStrictApi } from "../types";

export function useField<TFormValues, TKey extends DeepNames<TFormValues>>({
  name,
  form,
}: UseFormFieldProps<TFormValues, TKey>): ReactFieldStrictApi<TFormValues, TKey> {
  const field = (form as FormControl<TFormValues>).getField(name);
  const { value, meta } = useSyncExternalStore(
    field.subscribe,
    field.getSnapshot,
    field.getSnapshot,
  );

  return {
    id: name,
    name,
    value,
    meta,
    form,
    handleChange: field.handleChange,
    handleBlur: field.handleBlur,
  };
}
