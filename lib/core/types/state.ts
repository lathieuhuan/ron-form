import type { DeepNames } from "./name-value";
import type { FieldErrors } from "./validation";

interface BaseMeta {
  /** user has blurred the field */
  isBlurred: boolean;
  /** user has blurred the field or changed the value */
  isTouched: boolean;
  /** user has changed the value of the field */
  isDirty: boolean;
  isValidating: boolean;
}

export interface FieldMeta<TFormValues> extends BaseMeta {
  errors: FieldErrors<DeepNames<TFormValues>>;
}

export interface FormMeta extends BaseMeta {
  submitCount: number;
}
