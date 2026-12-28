import type { FormDiagnostic } from "./errors";
import type { ChangeCause } from "./form-api";
import type { FieldMeta, FormMeta } from "./state";
import type { ValidationCause } from "./validation";

export type FormDiagnosticEvent = {
  type: "diagnostic";
  diagnostic: FormDiagnostic;
  timestamp: number;
};

export type FormFieldValueEvent = {
  type: "field:value";
  path: string;
  oldValue: unknown;
  value: unknown;
  cause: ChangeCause;
  replacedArray: boolean;
  timestamp: number;
};

export type FormFieldMetaEvent = {
  type: "field:meta";
  path: string;
  fieldId: string | null;
  prevMeta: FieldMeta<any>;
  nextMeta: FieldMeta<any>;
  timestamp: number;
};

export type FormFieldArrayEvent =
  | {
      type: "field:array";
      path: string;
      operation: "insert";
      args: { index: number; value: unknown };
      lengthBefore: number;
      lengthAfter: number;
      timestamp: number;
    }
  | {
      type: "field:array";
      path: string;
      operation: "remove";
      args: { index: number };
      lengthBefore: number;
      lengthAfter: number;
      timestamp: number;
    }
  | {
      type: "field:array";
      path: string;
      operation: "move";
      args: { fromIndex: number; toIndex: number };
      lengthBefore: number;
      lengthAfter: number;
      timestamp: number;
    }
  | {
      type: "field:array";
      path: string;
      operation: "swap";
      args: { indexA: number; indexB: number };
      lengthBefore: number;
      lengthAfter: number;
      timestamp: number;
    };

export type FormSyncValidationEvent = {
  type: "validation:sync";
  path: string;
  cause: ValidationCause;
  durationMs: number;
  errorCount: number;
  timestamp: number;
};

export type FormAsyncValidationScheduledEvent = {
  type: "validation:async:scheduled";
  path: string;
  fieldId: string;
  cause: ValidationCause;
  debounceMs: number;
  timestamp: number;
};

export type FormAsyncValidationStartEvent = {
  type: "validation:async:start";
  path: string;
  fieldId: string;
  cause: ValidationCause;
  timestamp: number;
};

export type AsyncValidationDiscardReason = "aborted" | "field-removed";

export type FormAsyncValidationEndEvent = {
  type: "validation:async:end";
  path: string;
  fieldId: string;
  cause: ValidationCause;
  durationMs: number;
  errorCount: number;
  discardedReason?: AsyncValidationDiscardReason;
  timestamp: number;
};

export type FormAsyncValidationCancelledEvent = {
  type: "validation:async:cancelled";
  path: string | null;
  fieldId: string;
  cause: ValidationCause;
  timestamp: number;
};

export type FormSubmitEvent = {
  type: "form:submit";
  valid: boolean;
  submitCount: number;
  errorFields: string[];
  timestamp: number;
};

export type FormResetEvent = {
  type: "form:reset";
  timestamp: number;
};

export type FormFieldNotifySkippedEvent = {
  type: "field:notify:skipped";
  path: string;
  reason: "unchanged";
  timestamp: number;
};

export type FormDevEvent =
  | FormDiagnosticEvent
  | FormFieldValueEvent
  | FormFieldMetaEvent
  | FormFieldArrayEvent
  | FormSyncValidationEvent
  | FormAsyncValidationScheduledEvent
  | FormAsyncValidationStartEvent
  | FormAsyncValidationEndEvent
  | FormAsyncValidationCancelledEvent
  | FormSubmitEvent
  | FormResetEvent
  | FormFieldNotifySkippedEvent;

export type DebugFieldSnapshot<TFormValues = unknown> = {
  readonly path: string;
  readonly fieldId: string | null;
  readonly value: unknown;
  readonly meta: FieldMeta<TFormValues>;
  readonly fieldSubscriberCount: number;
  readonly valueSubscriberCount: number;
};

export type DebugValidatorsSnapshot = {
  readonly sync: {
    readonly change: readonly string[];
    readonly blur: readonly string[];
  };
  readonly async: {
    readonly change: readonly string[];
    readonly blur: readonly string[];
  };
};

export type DebugPendingAsyncItem = {
  readonly path: string | null;
  readonly fieldId: string;
  readonly cause: ValidationCause;
  readonly status: "debouncing" | "running";
};

export type FormDebugSnapshot<TFormValues = unknown> = {
  readonly values: TFormValues;
  readonly defaultValues: TFormValues;
  readonly formMeta: FormMeta;
  readonly fields: readonly DebugFieldSnapshot<TFormValues>[];
  readonly validators: DebugValidatorsSnapshot;
  readonly pendingAsync: readonly DebugPendingAsyncItem[];
};
