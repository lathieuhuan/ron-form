import type { DeepKeys, FieldError, FieldState, FormControl } from "@lib/core";
import { ERROR_CAUSES, FieldControl } from "@lib/core";
import { useEffect, useState } from "react";
import type { UseFormFieldProps } from "../createContexts";
import type { ReactFieldStrictApi } from "../types";

export function useField<TFormValues, TKey extends DeepKeys<TFormValues>>({
  name,
  form,
}: UseFormFieldProps<TFormValues, TKey>): ReactFieldStrictApi<TFormValues, TKey> {
  const [api, setApi] = useState(() => {
    return new FieldControl(form as FormControl<TFormValues>, name);
  });
  const [state, setState] = useState<FieldState<TFormValues, TKey>>(() => {
    return form.getFieldState(name);
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentional
  useEffect(() => {
    let newApi = api;

    if (api.form !== form || api.name !== name) {
      newApi = new FieldControl(form as FormControl<TFormValues>, name);
      setApi(newApi);
    }

    const value = form.getFieldValue(name);
    const meta = form.getFieldMeta(name);
    const errorMap = form.getFieldErrorMap(name);

    if (value !== state.value || meta !== state.meta || errorMap !== state.errorMap) {
      setState({ value, meta, errorMap });
    }

    return form.subscribeField(name, setState);
  }, [form, name]);

  return {
    id: name,
    name,
    value: state.value,
    meta: state.meta,
    errorMap: state.errorMap,
    form,
    get errors() {
      return ERROR_CAUSES.reduce<FieldError<TKey>[]>((acc, cause) => {
        const errors = state.errorMap[cause] || [];
        acc.push(...errors);
        return acc;
      }, []);
    },
    handleChange: api.handleChange,
    handleBlur: api.handleBlur,
  };
}
