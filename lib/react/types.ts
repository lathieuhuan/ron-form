import type {
  DeepNames,
  DeepValue,
  FieldApi,
  FieldMeta,
  FormApi,
  HandleChangeOptions,
} from "../core";

// TODO remove if not used
export interface ReactFieldLooseApi<TFormValues> {
  id: string;
  name: string;
  value: any;
  meta: FieldMeta<TFormValues>;
  form: FormApi<TFormValues>;
  handleChange(value: any, options?: HandleChangeOptions): void;
  handleTouch(): void;
  handleBlur(): void;
}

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

// TODO remove if not used
export type ReactFieldApi<TFormValues, TName extends string> =
  TName extends DeepNames<TFormValues>
    ? ReactFieldStrictApi<TFormValues, TName>
    : ReactFieldLooseApi<TFormValues>;
