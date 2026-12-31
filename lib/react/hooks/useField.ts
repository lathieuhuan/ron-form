import type { DeepNames, FormApi, FormControl } from "../../core";
import { type ChangeCause, type DeepValue, type FieldApi, FieldControl } from "../../core";
import type { ReactFieldStrictApi } from "../types";
import { useFieldMeta } from "./useFieldMeta";
import { useFieldValue, type ValueEqualityFn } from "./useFieldValue";

export type UseFieldProps<TFormValues, TName extends DeepNames<TFormValues>> = {
  name: TName;
  form: FormApi<TFormValues>;
  defaultChangeCause?: ChangeCause;
  isEqual?: ValueEqualityFn<DeepValue<TFormValues, TName>>;
};

/** `handleChange`, `handleBlur`, & `handleTouch` are not stable references */
export function useField<TFormValues, TName extends DeepNames<TFormValues>>({
  name,
  form,
  defaultChangeCause,
  isEqual,
}: UseFieldProps<TFormValues, TName>): ReactFieldStrictApi<TFormValues, TName> {
  const field: FieldApi<TFormValues, TName> = new FieldControl(
    form as FormControl<TFormValues>,
    name,
    {
      defaultChangeCause,
    },
  );

  const value = useFieldValue({ name, form, isEqual });
  const meta = useFieldMeta({ name, form });

  return {
    id: name,
    name,
    value,
    meta,
    form,
    getMeta: field.getMeta,
    subscribeMeta: field.subscribeMeta,
    getValue: field.getValue,
    subscribeValue: field.subscribeValue,
    handleChange: field.handleChange,
    handleBlur: field.handleBlur,
    handleTouch: field.handleTouch,
  };
}
