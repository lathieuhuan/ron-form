import type { ChangeCause, DeepNames, DeepValue, FormApi } from "../../core";
import type { ReactFieldArrayApi } from "../types";
import { useField } from "./useField";
import type { ValueEqualityFn } from "./useFieldValue";

export type UseFieldArrayProps<TFormValues, TName extends DeepNames<TFormValues>> = {
  name: TName;
  form: FormApi<TFormValues>;
  defaultChangeCause?: ChangeCause;
  isEqual?: ValueEqualityFn<DeepValue<TFormValues, TName>>;
};

/**
 * `handleChange`, `handleBlur`, `handleTouch`, `getValue`, `getItemId`, `getItemIds`,
 * `insert`, `remove`, `move`, & `swap` are not stable references
 */
export function useFieldArray<TFormValues, TName extends DeepNames<TFormValues>>({
  name,
  form,
  defaultChangeCause,
  isEqual,
}: UseFieldArrayProps<TFormValues, TName>): ReactFieldArrayApi<TFormValues, TName> {
  const field = useField({
    name,
    form,
    defaultChangeCause,
    isEqual,
  });

  const fieldArray = form.getFieldArray(name, {
    defaultChangeCause,
  });

  return {
    ...field,
    getItemId: fieldArray.getItemId,
    getItemIds: fieldArray.getItemIds,
    insert: fieldArray.insert,
    remove: fieldArray.remove,
    move: fieldArray.move,
    swap: fieldArray.swap,
  };
}
