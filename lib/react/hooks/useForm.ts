import { useState } from "react";
import { type FormApi, FormControl, type FormControlOptions } from "../../core";

export interface UseFormOptions<TFormValues> extends FormControlOptions<TFormValues> {}

export function useForm<TFormValues>(options?: UseFormOptions<TFormValues>) {
  const [formControl] = useState(() => new FormControl<TFormValues>(options));

  return formControl as FormApi<TFormValues>;
}
