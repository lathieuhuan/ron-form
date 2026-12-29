import type {
  ChangeCause,
  ErrorCauseType,
  FieldErrors,
  FieldMeta,
  FormMeta,
  ValidationCause,
} from "./types";
import { exhaustiveArray } from "./utils/exhaustiveArray";

export const DEFAULT_CHANGE_CAUSE = "programmatic" as const satisfies ChangeCause;

export const VALIDATION_CAUSES = exhaustiveArray<ValidationCause>()(["change", "blur"]);

export const ERROR_CAUSES = exhaustiveArray<ErrorCauseType>()([
  "change",
  "blur",
  "changeAsync",
  "blurAsync",
]);

export const DEFAULT_ERRORS: FieldErrors<any> = {
  change: [],
  blur: [],
  changeAsync: [],
  blurAsync: [],
};

export const DEFAULT_META = {
  isBlurred: false,
  isTouched: false,
  isDirty: false,
  isValidating: false,
  errors: DEFAULT_ERRORS,
} as const satisfies FieldMeta<any>;

export const DEFAULT_FORM_META: FormMeta = {
  isBlurred: false,
  isTouched: false,
  isDirty: false,
  isValidating: false,
  submitCount: 0,
};
