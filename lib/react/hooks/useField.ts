import { useEffect, useState } from "react";
import type { DeepNames, FieldError, FieldState, FormControl } from "../../core";
import { ERROR_CAUSES, FieldControl } from "../../core";
import type { UseFormFieldProps } from "../createContexts";
import type { ReactFieldStrictApi } from "../types";

export function useField<TFormValues, TKey extends DeepNames<TFormValues>>({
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

    if (value !== state.value || meta !== state.meta) {
      setState({ value, meta });
    }

    return form.subscribeField(name, setState);
  }, [form, name]);

  return {
    id: name,
    name,
    value: state.value,
    meta: state.meta,
    form,
    get errors() {
      return ERROR_CAUSES.reduce<FieldError<TKey>[]>((acc, cause) => {
        const errors = state.meta.errors[cause] || [];
        acc.push(...(errors as FieldError<TKey>[]));
        return acc;
      }, []);
    },
    handleChange: api.handleChange,
    handleBlur: api.handleBlur,
  };
}
