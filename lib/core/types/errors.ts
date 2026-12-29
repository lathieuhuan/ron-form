import type { ValidationCause } from "./validation";

export type SetValueFailureReason = "NULL_ROOT" | "NON_OBJECT_SEGMENT" | "WRITE_ERROR";

export type ArrayOperation = "insert" | "remove" | "move" | "swap";

export type FormErrorContextMap = {
  INTERNAL_INVARIANT: {
    operation: string;
    fieldId?: string;
    arrayId?: string;
    details: string;
  };
  UNSUPPORTED_FIELD_KEY: {
    path: string;
    segment: string;
  };
  SET_VALUE_FAILED: {
    path: string;
    reason: SetValueFailureReason;
    segment?: string;
    cause?: unknown;
  };
  ARRAY_TARGET_NOT_ARRAY: {
    path: string;
    operation: ArrayOperation | "read";
    actualType: string;
  };
  ARRAY_INDEX_OUT_OF_BOUNDS: {
    path: string;
    operation: ArrayOperation;
    index: number;
    secondIndex?: number;
    length: number;
  };
  META_FIELD_UNRESOLVABLE: {
    path: string;
  };
  ASYNC_VALIDATOR_THREW: {
    path: string;
    cause: ValidationCause;
    error: unknown;
  };
};

export type FormErrorCode = keyof FormErrorContextMap;

export type FormDiagnosticCode = Exclude<
  FormErrorCode,
  "INTERNAL_INVARIANT" | "UNSUPPORTED_FIELD_KEY"
>;

export type FormDiagnosticSeverity = "error" | "warn";

type FormDiagnosticSeverityMap = {
  SET_VALUE_FAILED: "error";
  ARRAY_TARGET_NOT_ARRAY: "error";
  ARRAY_INDEX_OUT_OF_BOUNDS: "warn";
  META_FIELD_UNRESOLVABLE: "warn";
  ASYNC_VALIDATOR_THREW: "warn";
};

export type FormDiagnosticByCode<TCode extends FormDiagnosticCode = FormDiagnosticCode> = {
  [K in TCode]: {
    code: K;
    severity: FormDiagnosticSeverityMap[K];
    message: string;
    path?: string;
    context: FormErrorContextMap[K];
    timestamp: number;
  };
}[TCode];

export type FormDiagnostic = FormDiagnosticByCode;

export type FormDiagnosticInput<TCode extends FormDiagnosticCode = FormDiagnosticCode> = {
  [K in TCode]: Omit<FormDiagnosticByCode<K>, "timestamp">;
}[TCode];
