import type { FormCoreOptions } from "../FormCore";
import type { FieldArrayApi, FieldArrayOptions } from "./array-api";
import type { FieldApi } from "./field-api";
import type { DeepNames, DeepValue } from "./name-value";
import type { FieldMeta, FormMeta } from "./state";
import type { Updater } from "./utils";
import type { FieldError, FieldErrors, ValidationCause } from "./validation";

// FOR EXTERNAL USE, do NOT define internal-only APIs in here

export interface FormMetaApi {
  get(): FormMeta;
  set(changes: Partial<FormMeta> | ((meta: FormMeta) => Partial<FormMeta>)): void;
  subscribe(subscriber: (meta: FormMeta) => void): () => void;
}

export type ChangeCause = "user" | "programmatic";

export interface ValueChangeData<TFormValues, TKey extends DeepNames<TFormValues>> {
  value: DeepValue<TFormValues, TKey>;
  oldValue: DeepValue<TFormValues, TKey>;
  cause: ChangeCause;
  form: FormApi<TFormValues>;
}

export interface SetFieldValueOptions {
  dontTouch?: boolean;
  dontDirty?: boolean;
  dontValidate?: boolean;
  cause?: ChangeCause;
}

export interface ValidateSyncOptions {
  shouldBlur: boolean;
  shouldTouch: boolean;
  shouldDirty: boolean;
}

export type ValueSubscribers<TFormValues> = {
  [key in DeepNames<TFormValues>]?: (props: ValueChangeData<TFormValues, key>) => void;
};

interface OnSubmitData<TFormValues> {
  values: TFormValues;
  form: FormApi<TFormValues>;
}

type AllFieldErrors<TFormValues> = Partial<
  Record<DeepNames<TFormValues>, FieldErrors<DeepNames<TFormValues>>>
>;

interface OnSubmitFailedData<TFormValues> {
  errors: AllFieldErrors<TFormValues>;
  form: FormApi<TFormValues>;
}

export interface FormApiOptions<TFormValues> extends FormCoreOptions<TFormValues> {
  valueSubscribers?: ValueSubscribers<TFormValues>;
  onSubmit?: (data: OnSubmitData<TFormValues>) => void;
  onSubmitFailed?: (data: OnSubmitFailedData<TFormValues>) => void;
}

export interface FormApi<TFormValues> {
  readonly values: TFormValues;
  readonly meta: FormMetaApi;

  getField<TField extends DeepNames<TFormValues>>(name: TField): FieldApi<TFormValues, TField>;

  getFieldArray<TField extends DeepNames<TFormValues>>(
    field: TField,
    options?: FieldArrayOptions,
  ): FieldArrayApi<TFormValues, TField>;

  getFieldValue<TField extends DeepNames<TFormValues>>(
    field: TField,
  ): DeepValue<TFormValues, TField>;

  getFieldMeta<TField extends DeepNames<TFormValues>>(field: TField): FieldMeta<TFormValues>;

  getFieldErrorMap<TField extends DeepNames<TFormValues>>(field: TField): FieldErrors<TField>;

  subscribeFieldMeta<TField extends DeepNames<TFormValues>>(
    key: TField,
    subscriber: (meta: FieldMeta<TFormValues>) => void,
  ): () => void;

  subscribeFieldValue<TField extends DeepNames<TFormValues>>(
    field: TField,
    subscriber: (props: ValueChangeData<TFormValues, TField>) => void,
  ): () => void;

  setFieldValue<TField extends DeepNames<TFormValues>>(
    field: TField,
    value: DeepValue<TFormValues, TField>,
    options?: SetFieldValueOptions,
  ): boolean;

  setFieldMeta<TField extends DeepNames<TFormValues>>(
    field: TField,
    updater: Updater<FieldMeta<TFormValues>>,
  ): void;

  validateSync<TField extends DeepNames<TFormValues>>(
    field: TField,
    cause: ValidationCause,
    options?: Partial<ValidateSyncOptions>,
  ): FieldError<TField>[];

  validateAsync<TField extends DeepNames<TFormValues>>(
    field: TField,
    cause: ValidationCause,
  ): Promise<FieldError<TField>[]>;

  isFieldError<TField extends DeepNames<TFormValues>>(name: TField): boolean;

  handleSubmit(): void;

  reset(): void;
}
