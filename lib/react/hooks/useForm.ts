import { useState } from "react";
import { type FormApi, type FormApiOptions, FormControl } from "../../core";

export type UseFormOptions<TFormValues> = FormApiOptions<TFormValues>;

export function useForm<TFormValues>(options?: UseFormOptions<TFormValues>) {
  const [formControl] = useState(() => new FormControl<TFormValues>(options));

  return formControl as FormApi<TFormValues>;
}
