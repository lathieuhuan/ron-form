import type {
  DeepNames,
  FieldApi,
  FieldMeta,
  FieldState,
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
  handleBlur(): void;
}

export interface ReactFieldStrictApi<
  TFormValues,
  TName extends DeepNames<TFormValues> = DeepNames<TFormValues>,
> extends FieldState<TFormValues, TName>,
    FieldApi<TFormValues, TName> {
  id: string;
  name: TName;
  form: FormApi<TFormValues>;
}

// TODO remove if not used
export type ReactFieldApi<TFormValues, TName extends string> =
  TName extends DeepNames<TFormValues>
    ? ReactFieldStrictApi<TFormValues, TName>
    : ReactFieldLooseApi<TFormValues>;
