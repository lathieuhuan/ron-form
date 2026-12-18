import { type FormApi, FormControl, type FormControlOptions } from "@lib/core";
import { useState } from "react";

export interface UseFormOptions<TFormValues> extends FormControlOptions<TFormValues> {}

export function useForm<TFormValues>(options?: UseFormOptions<TFormValues>) {
  const [formControl] = useState(() => new FormControl<TFormValues>(options));

  return formControl as FormApi<TFormValues>;
}
