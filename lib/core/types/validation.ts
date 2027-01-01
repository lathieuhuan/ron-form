import type { FormApi } from "./form-api";
import type { DeepValue, WildcardDeepNames } from "./name-value";

export type ValidationCause = "change" | "blur";

export type ErrorCauseType = ValidationCause | `${ValidationCause}Async`;

// ===== ERRORS =====

export type RawError = string | { message: string };

// biome-ignore lint/suspicious/noEmptyInterface: intentional for declaration merging
export interface ErrorMeta {}

export interface FieldError<TKey> {
  path: TKey;
  type: ErrorCauseType;
  message: string;
  meta: ErrorMeta;
}

export type FieldErrors<TKey = string> = {
  [type in ErrorCauseType]: FieldError<TKey>[];
};

// ===== VALIDATORS =====

export type ValidationResult = RawError | RawError[] | null | undefined;

export type Validator<TValues, TDeepKey extends WildcardDeepNames<TValues>> = (
  value: DeepValue<TValues, TDeepKey>,
  form: FormApi<TValues>,
) => ValidationResult;

export type ValidatorKey<TFormValues> = WildcardDeepNames<TFormValues>;

export type FormValidators<TFormValues> = {
  [AK in ValidatorKey<TFormValues>]?: Validator<TFormValues, AK>;
};

export type AsyncValidator<TValues, TDeepKey> = (
  value: DeepValue<TValues, TDeepKey>,
  form: FormApi<TValues>,
) => Promise<ValidationResult>;

export type FormAsyncValidators<TFormValues> = {
  [K in ValidatorKey<TFormValues>]?: AsyncValidator<TFormValues, K>;
};

export type ValidatorMap<TFormValues> = Record<ValidationCause, FormValidators<TFormValues>>;

export type AsyncValidatorMap<TFormValues> = Record<
  ValidationCause,
  FormAsyncValidators<TFormValues>
>;
