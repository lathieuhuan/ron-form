import { RonFormError } from "../core/RonFormError";
import type { FieldError, FormDevEvent, Noop } from "../core/types";
import type {
  AnyInspectableForm,
  DevToolsEventEntry,
  DevToolsEventFilter,
  DevToolsSnapshot,
  FormDevTools,
  FormDevToolsOptions,
  InspectableForm,
  InternalFormHandle,
  RegisteredFormSnapshot,
  RegisterFormOptions,
  ValidateFieldActionOptions,
  ValidateFieldActionResult,
} from "./types";
import {
  captureDiagnosticStack,
  filterDevToolsEvents,
  getEventCategory,
  resolveInternalForm,
  safeJsonStringify,
} from "./utils";

const DEFAULT_MAX_EVENTS = 500;

interface RegisteredFormRecord {
  readonly id: string;
  name: string;
  readonly registeredAt: number;
  readonly form: InternalFormHandle;
  refCount: number;
  readonly unsubscribeDevBus: Noop;
  readonly unsubscribeMeta: Noop;
  events: DevToolsEventEntry[];
  errorCount: number;
  warnCount: number;
  totalEvents: number;
  droppedEvents: number;
  cachedSnapshot: RegisteredFormSnapshot | null;
}

export function createFormDevTools(options: FormDevToolsOptions = {}): FormDevTools {
  const maxEvents = Math.max(0, Math.floor(options.maxEvents ?? DEFAULT_MAX_EVENTS));
  const captureStack = options.captureStack ?? true;

  const records = new Map<string, RegisteredFormRecord>();
  const formToId = new Map<InternalFormHandle, string>();
  const listeners = new Set<Noop>();

  let paused = false;
  let selectedFormId: string | null = null;
  let nextFormNumber = 1;
  let nextEventId = 1;
  let cachedSnapshot: DevToolsSnapshot | null = null;

  const notify = (): void => {
    for (const listener of Array.from(listeners)) {
      listener();
    }
  };

  const invalidateAll = (): void => {
    for (const record of records.values()) {
      record.cachedSnapshot = null;
    }
    cachedSnapshot = null;
  };

  const buildFormSnapshot = (record: RegisteredFormRecord): RegisteredFormSnapshot => {
    if (record.cachedSnapshot) {
      return record.cachedSnapshot;
    }

    const snapshot: RegisteredFormSnapshot = {
      id: record.id,
      name: record.name,
      registeredAt: record.registeredAt,
      errorCount: record.errorCount,
      warnCount: record.warnCount,
      totalEvents: record.totalEvents,
      droppedEvents: record.droppedEvents,
      events: [...record.events],
      debugSnapshot: record.form._getDebugSnapshot(),
    };

    record.cachedSnapshot = snapshot;
    return snapshot;
  };

  const getSnapshot = (): DevToolsSnapshot => {
    if (cachedSnapshot) {
      return cachedSnapshot;
    }

    const forms: RegisteredFormSnapshot[] = [];
    let errorCount = 0;
    let warnCount = 0;

    for (const record of records.values()) {
      const formSnapshot = buildFormSnapshot(record);
      forms.push(formSnapshot);
      errorCount += formSnapshot.errorCount;
      warnCount += formSnapshot.warnCount;
    }

    cachedSnapshot = {
      paused,
      selectedFormId,
      forms,
      errorCount,
      warnCount,
    };

    return cachedSnapshot;
  };

  const getFormSnapshot = (formId: string): RegisteredFormSnapshot | undefined => {
    const record = records.get(formId);

    if (!record) {
      return undefined;
    }

    return buildFormSnapshot(record);
  };

  const removeRecord = (record: RegisteredFormRecord): void => {
    record.unsubscribeDevBus();
    record.unsubscribeMeta();
    records.delete(record.id);
    formToId.delete(record.form);

    if (selectedFormId === record.id) {
      const firstRemaining = records.keys().next();
      selectedFormId = firstRemaining.done ? null : firstRemaining.value;
    }

    cachedSnapshot = null;
    notify();
  };

  const register = <TFormValues>(
    form: InspectableForm<TFormValues>,
    registerOptions?: RegisterFormOptions,
  ): Noop => {
    const handle = resolveInternalForm(form);
    const existingId = formToId.get(handle);

    if (existingId !== undefined) {
      const existing = records.get(existingId);

      if (existing) {
        if (registerOptions?.id !== undefined && registerOptions.id !== existing.id) {
          throw new RonFormError(
            "INTERNAL_INVARIANT",
            `Form is already registered under id "${existing.id}" and cannot be re-registered as "${registerOptions.id}".`,
            {
              context: {
                operation: "devtools.register",
                details: `Conflicting id "${registerOptions.id}" for form already registered as "${existing.id}".`,
              },
            },
          );
        }

        existing.refCount++;

        if (registerOptions?.name !== undefined && registerOptions.name !== existing.name) {
          existing.name = registerOptions.name;
          existing.cachedSnapshot = null;
          cachedSnapshot = null;
          notify();
        }

        let unsubscribed = false;
        return () => {
          if (unsubscribed) {
            return;
          }
          unsubscribed = true;

          existing.refCount--;
          if (existing.refCount <= 0 && records.get(existing.id) === existing) {
            removeRecord(existing);
          }
        };
      }
    }

    let id: string;
    let defaultName: string;

    if (registerOptions?.id !== undefined) {
      if (records.has(registerOptions.id)) {
        throw new RonFormError(
          "INTERNAL_INVARIANT",
          `A different form is already registered with id "${registerOptions.id}".`,
          {
            context: {
              operation: "devtools.register",
              details: `Duplicate form id "${registerOptions.id}".`,
            },
          },
        );
      }

      id = registerOptions.id;
      defaultName = registerOptions.id;
    } else {
      let generatedNumber = nextFormNumber++;
      while (records.has(`form-${generatedNumber}`)) {
        generatedNumber = nextFormNumber++;
      }

      id = `form-${generatedNumber}`;
      defaultName = `Form ${generatedNumber}`;
    }

    const name = registerOptions?.name ?? defaultName;

    const handleDevEvent = (event: FormDevEvent): void => {
      if (paused) {
        return;
      }

      const record = records.get(id);
      if (!record) {
        return;
      }

      const stack =
        captureStack && event.type === "diagnostic" ? captureDiagnosticStack() : undefined;

      const entry: DevToolsEventEntry = {
        id: nextEventId++,
        formId: id,
        category: getEventCategory(event),
        event,
        timestamp: event.timestamp,
        ...(stack !== undefined ? { stack } : {}),
      };

      record.totalEvents++;

      if (event.type === "diagnostic") {
        if (event.diagnostic.severity === "error") {
          record.errorCount++;
        } else {
          record.warnCount++;
        }
      }

      if (maxEvents === 0) {
        record.droppedEvents++;
      } else {
        if (record.events.length >= maxEvents) {
          record.events.shift();
          record.droppedEvents++;
        }
        record.events.push(entry);
      }

      record.cachedSnapshot = null;
      cachedSnapshot = null;
      notify();
    };

    const handleMetaChange = (): void => {
      if (paused) {
        return;
      }

      const record = records.get(id);
      if (!record) {
        return;
      }

      record.cachedSnapshot = null;
      cachedSnapshot = null;
      notify();
    };

    const unsubscribeDevBus = handle._devBus.subscribe(handleDevEvent);
    const unsubscribeMeta = handle.meta.subscribe(handleMetaChange);

    const record: RegisteredFormRecord = {
      id,
      name,
      registeredAt: Date.now(),
      form: handle,
      refCount: 1,
      unsubscribeDevBus,
      unsubscribeMeta,
      events: [],
      errorCount: 0,
      warnCount: 0,
      totalEvents: 0,
      droppedEvents: 0,
      cachedSnapshot: null,
    };

    records.set(id, record);
    formToId.set(handle, id);

    if (selectedFormId === null) {
      selectedFormId = id;
    }

    cachedSnapshot = null;
    notify();

    let unsubscribed = false;
    return () => {
      if (unsubscribed) {
        return;
      }
      unsubscribed = true;

      record.refCount--;
      if (record.refCount <= 0 && records.get(id) === record) {
        removeRecord(record);
      }
    };
  };

  const subscribe = (listener: Noop): Noop => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const selectForm = (formId: string | null): void => {
    if (formId !== null && !records.has(formId)) {
      return;
    }

    if (selectedFormId === formId) {
      return;
    }

    selectedFormId = formId;
    cachedSnapshot = null;
    notify();
  };

  const pause = (): void => {
    if (paused) {
      return;
    }

    paused = true;
    cachedSnapshot = null;
    notify();
  };

  const resume = (): void => {
    if (!paused) {
      return;
    }

    paused = false;
    invalidateAll();
    notify();
  };

  const isPaused = (): boolean => paused;

  const clearRecord = (record: RegisteredFormRecord): void => {
    record.events = [];
    record.errorCount = 0;
    record.warnCount = 0;
    record.totalEvents = 0;
    record.droppedEvents = 0;
    record.cachedSnapshot = null;
  };

  const clear = (formId?: string): void => {
    if (formId !== undefined) {
      const record = records.get(formId);
      if (!record) {
        return;
      }
      clearRecord(record);
    } else {
      for (const record of records.values()) {
        clearRecord(record);
      }
    }

    cachedSnapshot = null;
    notify();
  };

  const markDiagnosticsRead = (formId?: string): void => {
    let changed = false;

    if (formId !== undefined) {
      const record = records.get(formId);
      if (!record) {
        return;
      }
      if (record.errorCount > 0 || record.warnCount > 0) {
        record.errorCount = 0;
        record.warnCount = 0;
        record.cachedSnapshot = null;
        changed = true;
      }
    } else {
      for (const record of records.values()) {
        if (record.errorCount > 0 || record.warnCount > 0) {
          record.errorCount = 0;
          record.warnCount = 0;
          record.cachedSnapshot = null;
          changed = true;
        }
      }
    }

    if (!changed) {
      return;
    }

    cachedSnapshot = null;
    notify();
  };

  const refresh = (formId?: string): void => {
    if (formId !== undefined) {
      const record = records.get(formId);
      if (!record) {
        return;
      }
      record.cachedSnapshot = null;
    } else {
      for (const record of records.values()) {
        record.cachedSnapshot = null;
      }
    }

    cachedSnapshot = null;
    notify();
  };

  const getEvents = (
    formId: string,
    filter?: DevToolsEventFilter,
  ): readonly DevToolsEventEntry[] => {
    const record = records.get(formId);

    if (!record) {
      return [];
    }

    return filterDevToolsEvents(record.events, filter);
  };

  const getDiagnostics = (
    formId: string,
    filter?: Omit<DevToolsEventFilter, "categories" | "types">,
  ): readonly DevToolsEventEntry[] => {
    return getEvents(formId, {
      ...filter,
      categories: ["diagnostic"],
    });
  };

  const serializeFormRecord = (record: RegisteredFormRecord) => {
    const formSnapshot = buildFormSnapshot(record);

    return {
      id: formSnapshot.id,
      name: formSnapshot.name,
      registeredAt: formSnapshot.registeredAt,
      errorCount: formSnapshot.errorCount,
      warnCount: formSnapshot.warnCount,
      totalEvents: formSnapshot.totalEvents,
      droppedEvents: formSnapshot.droppedEvents,
      snapshot: formSnapshot.debugSnapshot,
      events: formSnapshot.events,
    };
  };

  const exportSnapshot = (formId?: string): string => {
    const exportedAt = new Date().toISOString();

    if (formId !== undefined) {
      const record = records.get(formId);
      return safeJsonStringify(
        {
          exportedAt,
          form: record ? serializeFormRecord(record) : null,
        },
        2,
      );
    }

    return safeJsonStringify(
      {
        exportedAt,
        forms: Array.from(records.values()).map(serializeFormRecord),
      },
      2,
    );
  };

  const reset = (formId: string): boolean => {
    const record = records.get(formId);

    if (!record || typeof record.form.reset !== "function") {
      return false;
    }

    record.form.reset();
    return true;
  };

  const submit = (formId: string): boolean => {
    const record = records.get(formId);

    if (!record || typeof record.form.handleSubmit !== "function") {
      return false;
    }

    record.form.handleSubmit();
    return true;
  };

  const validateField = async (
    formId: string,
    path: string,
    actionOptions: ValidateFieldActionOptions = {},
  ): Promise<ValidateFieldActionResult | null> => {
    const record = records.get(formId);

    if (!record) {
      return null;
    }

    const {
      cause = "change",
      mode = "both",
      syncOptions,
      runAsyncOnSyncError = false,
    } = actionOptions;
    const { form } = record;

    const hasSync = typeof form.validateSync === "function";
    const hasAsync = typeof form.validateAsync === "function";

    if (mode === "sync" && !hasSync) {
      return null;
    }

    if (mode === "async" && !hasAsync) {
      return null;
    }

    if (mode === "both" && !hasSync && !hasAsync) {
      return null;
    }

    let syncErrors: FieldError<string>[] = [];
    let asyncErrors: FieldError<string>[] = [];

    if ((mode === "sync" || mode === "both") && form.validateSync) {
      syncErrors = form.validateSync(path, cause, syncOptions);
    }

    const shouldRunAsync =
      (mode === "async" || (mode === "both" && (runAsyncOnSyncError || syncErrors.length === 0))) &&
      form.validateAsync;

    if (shouldRunAsync && form.validateAsync) {
      asyncErrors = await form.validateAsync(path, cause);
    }

    return {
      syncErrors,
      asyncErrors,
    };
  };

  const _getForm = (formId: string): AnyInspectableForm | undefined => {
    const record = records.get(formId);

    if (!record) {
      return undefined;
    }

    return record.form as unknown as AnyInspectableForm;
  };

  const destroy = (): void => {
    for (const record of Array.from(records.values())) {
      record.unsubscribeDevBus();
      record.unsubscribeMeta();
    }

    records.clear();
    formToId.clear();
    listeners.clear();
    selectedFormId = null;
    cachedSnapshot = null;
  };

  return {
    register,
    getSnapshot,
    getFormSnapshot,
    subscribe,
    selectForm,
    pause,
    resume,
    isPaused,
    clear,
    markDiagnosticsRead,
    refresh,
    getEvents,
    getDiagnostics,
    exportSnapshot,
    reset,
    submit,
    validateField,
    _getForm,
    destroy,
  };
}
