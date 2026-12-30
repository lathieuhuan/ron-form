import { useSyncExternalStore } from "react";
import type { FormApi, FormMeta } from "../../core";

export function useFormMeta<TFormValues>(form: FormApi<TFormValues>): FormMeta {
  return useSyncExternalStore(form.meta.subscribe, form.meta.get, form.meta.get);
}
