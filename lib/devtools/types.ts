import type { FormCore } from "../core/FormCore";
import type {
  FieldError,
  FormApi,
  FormDebugSnapshot,
  FormDevEvent,
  FormDiagnostic,
  FormDiagnosticCode,
  FormDiagnosticSeverity,
  FormMetaApi,
  Noop,
  ValidateSyncOptions,
  ValidationCause,
} from "../core/types";
import type { Subject } from "../core/utils/createSubject";

export interface AnyInspectableForm {
  readonly values: unknown;
  readonly meta: FormMetaApi;
  getFieldValue(field: never): unknown;
  getFieldMeta(field: never): unknown;
}

export type InspectableForm<TFormValues = never> = [TFormValues] extends [never]
  ? AnyInspectableForm
  : FormApi<TFormValues> | FormCore<TFormValues> | AnyInspectableForm;

export type FormDevEventCategory =
  "diagnostic" | "value" | "meta" | "array" | "validation" | "form";

export interface DevToolsEventEntry {
  /** Monotonically increasing sequence ID across the DevTools controller */
  readonly id: number;
  readonly formId: string;
  readonly category: FormDevEventCategory;
  readonly event: FormDevEvent;
  readonly timestamp: number;
  /** Call-site stack captured synchronously when a diagnostic event arrives */
  readonly stack?: string;
}

export interface DevToolsEventFilter {
  readonly categories?: readonly FormDevEventCategory[];
  readonly types?: readonly FormDevEvent["type"][];
  readonly severities?: readonly FormDiagnosticSeverity[];
  readonly codes?: readonly FormDiagnosticCode[];
  readonly pathPrefix?: string;
  readonly query?: string;
}

export interface RegisterFormOptions {
  readonly id?: string;
  readonly name?: string;
}

export interface FormDevToolsOptions {
  /** Maximum number of events retained per registered form (default: 500) */
  readonly maxEvents?: number;
  /** Synchronously capture stack traces on diagnostic events (default: true) */
  readonly captureStack?: boolean;
}

export interface RegisteredFormSnapshot {
  readonly id: string;
  readonly name: string;
  readonly registeredAt: number;
  readonly errorCount: number;
  readonly warnCount: number;
  readonly totalEvents: number;
  readonly droppedEvents: number;
  readonly events: readonly DevToolsEventEntry[];
  readonly debugSnapshot: FormDebugSnapshot<unknown>;
}

export interface DevToolsSnapshot {
  readonly paused: boolean;
  readonly selectedFormId: string | null;
  readonly forms: readonly RegisteredFormSnapshot[];
  readonly errorCount: number;
  readonly warnCount: number;
}

export interface ValidateFieldActionOptions {
  readonly cause?: ValidationCause;
  readonly mode?: "sync" | "async" | "both";
  readonly syncOptions?: Partial<ValidateSyncOptions>;
  readonly runAsyncOnSyncError?: boolean;
}

export interface ValidateFieldActionResult {
  readonly syncErrors: readonly FieldError<string>[];
  readonly asyncErrors: readonly FieldError<string>[];
}

export interface FormDevTools {
  register<TFormValues>(form: InspectableForm<TFormValues>, options?: RegisterFormOptions): Noop;
  getSnapshot(): DevToolsSnapshot;
  getFormSnapshot(formId: string): RegisteredFormSnapshot | undefined;
  subscribe(listener: Noop): Noop;
  selectForm(formId: string | null): void;
  pause(): void;
  resume(): void;
  isPaused(): boolean;
  clear(formId?: string): void;
  markDiagnosticsRead(formId?: string): void;
  refresh(formId?: string): void;
  getEvents(formId: string, filter?: DevToolsEventFilter): readonly DevToolsEventEntry[];
  getDiagnostics(
    formId: string,
    filter?: Omit<DevToolsEventFilter, "categories" | "types">,
  ): readonly DevToolsEventEntry[];
  exportSnapshot(formId?: string): string;
  reset(formId: string): boolean;
  submit(formId: string): boolean;
  validateField(
    formId: string,
    path: string,
    options?: ValidateFieldActionOptions,
  ): Promise<ValidateFieldActionResult | null>;
  /** @internal */
  _getForm(formId: string): AnyInspectableForm | undefined;
  destroy(): void;
}

export interface ConsoleLoggerLike {
  error: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  log: (...args: unknown[]) => void;
  groupCollapsed?: (...args: unknown[]) => void;
  groupEnd?: () => void;
}

export interface ConsoleLoggerOptions {
  /** Custom prefix label shown in logs (default: "[ron-form]") */
  readonly prefix?: string;
  /** Optional form name displayed in the log prefix */
  readonly formName?: string;
  /** Whether to log diagnostic events (default: true) */
  readonly diagnostics?: boolean;
  /** Diagnostic severities to include (default: ["error", "warn"]) */
  readonly severities?: readonly FormDiagnosticSeverity[];
  /** Whether to log non-diagnostic lifecycle trace events (default: false) */
  readonly traces?: boolean;
  /** Limit trace logs to specific event categories (only applies when traces is true) */
  readonly categories?: readonly Exclude<FormDevEventCategory, "diagnostic">[];
  /** Limit trace logs to specific event types (only applies when traces is true) */
  readonly eventTypes?: readonly Exclude<FormDevEvent["type"], "diagnostic">[];
  /** Custom predicate for filtering any event */
  readonly filter?: (event: FormDevEvent) => boolean;
  /** Wrap trace details with console.groupCollapsed when available (default: true) */
  readonly collapsed?: boolean;
  /** Custom console target (default: globalThis.console) */
  readonly logger?: ConsoleLoggerLike;
}

export interface StrictModeOptions {
  /** Also throw RonFormError on "warn" severity diagnostics (default: false) */
  readonly throwOnWarn?: boolean;
  /** Diagnostic codes that should never throw */
  readonly ignoreCodes?: readonly FormDiagnosticCode[];
  /** Optional custom predicate; only throws when it returns true */
  readonly filter?: (diagnostic: FormDiagnostic) => boolean;
}

export interface InternalFormHandle {
  readonly _devBus: Subject<FormDevEvent>;
  _getDebugSnapshot(): FormDebugSnapshot<unknown>;
  readonly meta: FormMetaApi;
  reset?: () => void;
  handleSubmit?: () => void;
  validateSync?: (
    field: string,
    cause: ValidationCause,
    options?: Partial<ValidateSyncOptions>,
  ) => FieldError<string>[];
  validateAsync?: (field: string, cause: ValidationCause) => Promise<FieldError<string>[]>;
}
