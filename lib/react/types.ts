import type {
  DeepItemValue,
  DeepNames,
  DeepValue,
  Except,
  FieldApi,
  FieldArrayApi,
  FieldMeta,
  FormApi,
} from "../core";

export interface ReactFieldStrictApi<
  TFormValues,
  TName extends DeepNames<TFormValues> = DeepNames<TFormValues>,
> extends FieldApi<TFormValues, TName> {
  id: string;
  name: TName;
  value: DeepValue<TFormValues, TName>;
  meta: FieldMeta<TFormValues>;
  form: FormApi<TFormValues>;
}

export type ReactFieldArrayApi<
  TFormValues,
  TName extends DeepNames<TFormValues> = DeepNames<TFormValues>,
  TItemValue = DeepItemValue<TFormValues, TName>,
> = ReactFieldStrictApi<TFormValues, TName> &
  Except<FieldArrayApi<TFormValues, TName, TItemValue>, "getValue">;
