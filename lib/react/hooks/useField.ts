import { useSyncExternalStore } from "react";
import type { DeepNames, FormApi, FormControl } from "../../core";
import type { ReactFieldStrictApi } from "../types";

type UseFieldProps<TFormValues, TName extends DeepNames<TFormValues>> = {
  name: TName;
  form: FormApi<TFormValues>;
};

export function useField<TFormValues, TName extends DeepNames<TFormValues>>({
  name,
  form,
}: UseFieldProps<TFormValues, TName>): ReactFieldStrictApi<TFormValues, TName> {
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
