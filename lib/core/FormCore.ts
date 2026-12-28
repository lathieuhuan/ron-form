import { DEFAULT_META, ERROR_CAUSES, VALIDATION_CAUSES } from "./constants";
import { type FieldId, FieldIdentityRegistry } from "./FieldIdentityRegistry";
import { FormMetaControl } from "./FormMetaControl";
import { RunningValidatorMap } from "./RunningValidatorMap";
import type {
  AsyncValidator,
  AsyncValidatorMap,
  DebugFieldSnapshot,
  DebugPendingAsyncItem,
  DeepNames,
  DeepValue,
  FieldErrors,
  FieldMeta,
  FieldState,
  FormAsyncValidators,
  FormDebugSnapshot,
  FormDevEvent,
  FormDiagnostic,
  FormDiagnosticInput,
  FormValidators,
  ValidationCause,
  Validator,
  ValidatorMap,
} from "./types";
import { clone } from "./utils/clone";
import { collectFieldPaths } from "./utils/collectFieldPaths";
import { createSubject, type Observer, type Subject } from "./utils/createSubject";
import { get } from "./utils/object";
import { Patcher } from "./utils/Patcher";
import { toWildCardDeepName } from "./utils/toWildCardDeepName";

type FieldSubjects<TFormValues, TKey extends DeepNames<TFormValues>> = Map<
  TKey,
  Subject<FieldState<TFormValues, TKey>>
>;

type TimeoutIdMapByCause = {
  [key in ValidationCause]: Map<FieldId, ReturnType<typeof setTimeout>>;
};

type AbortControllerMapByCause = {
  [key in ValidationCause]: Map<FieldId, AbortController>;
};

export type ValidationSpec<TFormValues, TName extends DeepNames<TFormValues>> = {
  cause: ValidationCause;
  name: TName;
  value: DeepValue<TFormValues, TName>;
  validator: Validator<TFormValues, TName> | undefined;
};

export type AsyncValidationSpec<TFormValues, TName extends DeepNames<TFormValues>> = {
  cause: ValidationCause;
  name: TName;
  value: DeepValue<TFormValues, TName>;
  validator: AsyncValidator<TFormValues, TName> | undefined;
};

export interface FormCoreOptions<TFormValues> {
  defaultValues?: TFormValues;
  changeValidators?: FormValidators<TFormValues>;
  changeAsyncValidators?: FormAsyncValidators<TFormValues>;
  blurValidators?: FormValidators<TFormValues>;
  blurAsyncValidators?: FormAsyncValidators<TFormValues>;
  asyncDebounceMs?: number;
}

export class FormCore<TFormValues> {
  _defaultValues: TFormValues;
  _values: TFormValues;
  meta: FormMetaControl;

  fieldMetaMap: Map<FieldId, FieldMeta<TFormValues>> = new Map();
  fieldIdRegistry = new FieldIdentityRegistry<TFormValues>();

  asyncDebounceMs: number;

  validators: ValidatorMap<TFormValues>;
  asyncValidators: AsyncValidatorMap<TFormValues>;

  timeoutIdMaps: TimeoutIdMapByCause = {
    change: new Map(),
    blur: new Map(),
  };
  abortCtrlMaps: AbortControllerMapByCause = {
    change: new Map(),
    blur: new Map(),
  };
  runningValidatorMap = new RunningValidatorMap();

  fieldSubjects: FieldSubjects<TFormValues, DeepNames<TFormValues>> = new Map();
  _devBus: Subject<FormDevEvent> = createSubject<FormDevEvent>();

  constructor({
    defaultValues,
    changeValidators,
    changeAsyncValidators,
    blurValidators,
    blurAsyncValidators,
    asyncDebounceMs = 300,
  }: FormCoreOptions<TFormValues> = {}) {
    this._defaultValues = defaultValues !== undefined ? clone(defaultValues) : ({} as TFormValues);
    this._values = clone(this._defaultValues);

    this.validators = {
      change: changeValidators !== undefined ? changeValidators : {},
      blur: blurValidators !== undefined ? blurValidators : {},
    };
    this.asyncValidators = {
      change: changeAsyncValidators !== undefined ? changeAsyncValidators : {},
      blur: blurAsyncValidators !== undefined ? blurAsyncValidators : {},
    };

    this.asyncDebounceMs = asyncDebounceMs;
    this.meta = new FormMetaControl();
  }

  get values() {
    return this._values;
  }

  _hasDevObservers = (): boolean => {
    return this._devBus.observers.length > 0;
  };

  _emitDevEvent = (factory: () => FormDevEvent): void => {
    this._devBus.next(factory);
  };

  _emitDiagnostic = (factory: () => FormDiagnosticInput): void => {
    this._emitDevEvent(() => {
      const timestamp = Date.now();
      const diagnostic: FormDiagnostic = {
        ...factory(),
        timestamp,
      };

      return {
        type: "diagnostic",
        diagnostic,
        timestamp,
      };
    });
  };

  validationSpec = <TName extends DeepNames<TFormValues>>(
    cause: ValidationCause,
    name: TName,
    value: DeepValue<TFormValues, TName> = this.getFieldValue(name),
  ): ValidationSpec<TFormValues, TName> => {
    const validatorKey = toWildCardDeepName<TFormValues>(name);

    return {
      cause,
      name,
      value,
      validator: this.validators[cause][validatorKey],
    };
  };

  asyncValidationSpec = <TName extends DeepNames<TFormValues>>(
    cause: ValidationCause,
    name: TName,
    value: DeepValue<TFormValues, TName> = this.getFieldValue(name),
  ): AsyncValidationSpec<TFormValues, TName> => {
    const validatorKey = toWildCardDeepName<TFormValues>(name);

    return {
      cause,
      name,
      value,
      validator: this.asyncValidators[cause][validatorKey],
    };
  };

  /**
   * @public
   */
  getFieldValue = <TName extends DeepNames<TFormValues>>(
    name: TName,
  ): DeepValue<TFormValues, TName> => {
    return get(this._values, name);
  };

  /**
   * @public
   */
  getFieldMeta = <TName extends DeepNames<TFormValues>>(name: TName): FieldMeta<TFormValues> => {
    if (this.fieldMetaMap.size === 0) {
      this.fieldIdRegistry.assertValidFieldPath(name);
      return DEFAULT_META;
    }

    const fieldId = this.fieldIdOf(name);

    if (fieldId == null) {
      return DEFAULT_META;
    }

    const meta = this.fieldMetaMap.get(fieldId);

    if (!meta) {
      return DEFAULT_META;
    }

    if (meta.errors === DEFAULT_META.errors) {
      return meta;
    }

    const errorPatcher = new Patcher(meta.errors);

    for (const cause of ERROR_CAUSES) {
      const currentErrors = meta.errors[cause];

      if (currentErrors.length === 0 || !currentErrors.some((error) => error.path !== name)) {
        continue;
      }

      const updatedErrors = currentErrors.map((error) =>
        error.path === name ? error : { ...error, path: name },
      );

      errorPatcher.set(cause, updatedErrors);
    }

    if (!errorPatcher.updated) {
      return meta;
    }

    const updatedMeta: FieldMeta<TFormValues> = {
      ...meta,
      errors: errorPatcher.value,
    };

    this.fieldMetaMap.set(fieldId, updatedMeta);

    return updatedMeta;
  };

  fieldIdOf = (name: DeepNames<TFormValues>): FieldId | null => {
    return this.fieldIdRegistry.toFieldId(name, this._values);
  };

  fieldNameFrom = (fieldId: FieldId): DeepNames<TFormValues> | null => {
    return this.fieldIdRegistry.toFieldKey(fieldId, this._values);
  };

  clearFieldTreeState = (prefix: FieldId): void => {
    const isRemoved = (fieldId: FieldId) =>
      this.fieldIdRegistry.isSameOrDescendant(fieldId, prefix);

    for (const fieldId of this.fieldMetaMap.keys()) {
      if (isRemoved(fieldId)) {
        this.fieldMetaMap.delete(fieldId);
      }
    }

    for (const cause of VALIDATION_CAUSES) {
      const cancelledFieldIds = new Set<FieldId>();

      for (const [fieldId, timeoutId] of this.timeoutIdMaps[cause]) {
        if (isRemoved(fieldId)) {
          clearTimeout(timeoutId);
          this.timeoutIdMaps[cause].delete(fieldId);
          cancelledFieldIds.add(fieldId);
        }
      }

      for (const [fieldId, abortCtrl] of this.abortCtrlMaps[cause]) {
        if (isRemoved(fieldId)) {
          if (!abortCtrl.signal.aborted) {
            cancelledFieldIds.add(fieldId);
          }
          abortCtrl.abort();
          this.abortCtrlMaps[cause].delete(fieldId);
        }
      }

      for (const fieldId of cancelledFieldIds) {
        this._emitDevEvent(() => ({
          type: "validation:async:cancelled",
          path: this.fieldNameFrom(fieldId),
          fieldId: fieldId,
          cause,
          timestamp: Date.now(),
        }));
      }
    }

    this.runningValidatorMap.removeWhere(isRemoved);
  };

  /**
   * @public
   */
  getFieldErrorMap = <TName extends DeepNames<TFormValues>>(name: TName): FieldErrors<TName> => {
    return this.getFieldMeta(name).errors as FieldErrors<TName>;
  };

  /**
   * @public
   */
  getFieldState = <TName extends DeepNames<TFormValues>>(
    name: TName,
  ): FieldState<TFormValues, TName> => {
    return {
      value: this.getFieldValue(name),
      meta: this.getFieldMeta(name),
    };
  };

  /**
   * @public
   */
  subscribeField = <TName extends DeepNames<TFormValues>>(
    key: TName,
    subscriber: Observer<FieldState<TFormValues, TName>>,
  ) => {
    const subject = this.fieldSubjects.get(key) || createSubject();

    this.fieldSubjects.set(key, subject);

    return (subject as Subject<FieldState<TFormValues, TName>>).subscribe(subscriber);
  };

  /**
   * If `value` is not passed AND
   * (`meta` is not passed/undefined OR is the same as the current one),
   * this method will short circuit and return `false`.
   * Otherwise, return `true`.
   */
  updateAndNotifyField = <TName extends DeepNames<TFormValues>>(
    name: TName,
    changes: Partial<FieldState<TFormValues, TName>>,
  ): boolean => {
    let { meta } = changes;
    const valueChanged = "value" in changes;

    const currentMeta = this.getFieldMeta(name);

    // Note: The meta passed in changes can already be the current one.
    meta = meta === undefined ? currentMeta : meta;

    if (!valueChanged && meta === currentMeta) {
      this._emitDevEvent(() => ({
        type: "field:notify:skipped",
        path: name,
        reason: "unchanged",
        timestamp: Date.now(),
      }));
      return false;
    }

    // TODO write test for value === undefined/null (e.g. clear value)
    const value = valueChanged
      ? (changes.value as DeepValue<TFormValues, TName>)
      : this.getFieldValue(name);

    const fieldId = this.fieldIdOf(name);

    if (fieldId != null) {
      this.fieldMetaMap.set(fieldId, meta);
    } else if (meta !== DEFAULT_META) {
      this._emitDiagnostic(() => ({
        code: "META_FIELD_UNRESOLVABLE",
        severity: "warn",
        message: `Cannot persist metadata for unresolvable field path "${name}".`,
        path: name,
        context: {
          path: name,
        },
      }));
    }

    if (meta !== currentMeta) {
      this._emitDevEvent(() => ({
        type: "field:meta",
        path: name,
        fieldId,
        prevMeta: currentMeta,
        nextMeta: meta,
        timestamp: Date.now(),
      }));
    }

    this.fieldSubjects.get(name)?.next({
      value,
      meta,
    });

    return true;
  };

  syncMeta = () => {
    let isBlurred = false;
    let isTouched = false;
    let isDirty = false;
    let isValidating = false;

    for (const meta of this.fieldMetaMap.values()) {
      isBlurred = isBlurred || meta.isBlurred;
      isValidating = isValidating || meta.isValidating;
      isTouched = isTouched || meta.isTouched;
      isDirty = isDirty || meta.isDirty;

      if (isBlurred && isTouched && isDirty && isValidating) {
        break;
      }
    }

    this.meta.set({
      isBlurred,
      isTouched,
      isDirty,
      isValidating,
    });
  };

  protected _buildDebugSnapshot = (
    extraPaths?: Iterable<DeepNames<TFormValues>>,
    getValueSubscriberCount?: (path: DeepNames<TFormValues>) => number,
  ): FormDebugSnapshot<TFormValues> => {
    const values = clone(this._values);
    const defaultValues = clone(this._defaultValues);
    const formMeta = { ...this.meta.get() };

    const pathSet = new Set<DeepNames<TFormValues>>(collectFieldPaths(this._values));

    for (const fieldId of this.fieldMetaMap.keys()) {
      const path = this.fieldNameFrom(fieldId);

      if (path != null) {
        pathSet.add(path);
      }
    }

    for (const [path, subject] of this.fieldSubjects.entries()) {
      if (subject.observers.length > 0) {
        pathSet.add(path);
      }
    }

    if (extraPaths) {
      for (const path of extraPaths) {
        pathSet.add(path);
      }
    }

    const fields: DebugFieldSnapshot<TFormValues>[] = [];

    for (const path of pathSet) {
      let fieldId: FieldId | null = null;
      let meta: FieldMeta<TFormValues> = DEFAULT_META;

      try {
        fieldId = this.fieldIdOf(path);
        meta = clone(this.getFieldMeta(path));
      } catch {
        fieldId = null;
      }

      fields.push({
        path,
        fieldId,
        value: get(values, path),
        meta,
        fieldSubscriberCount: this.fieldSubjects.get(path)?.observers.length ?? 0,
        valueSubscriberCount: getValueSubscriberCount?.(path) ?? 0,
      });
    }

    const activeValidatorKeys = (record: Record<string, unknown>): string[] =>
      Object.keys(record).filter((key) => record[key] != null);

    const pendingAsync: DebugPendingAsyncItem[] = [];

    for (const cause of VALIDATION_CAUSES) {
      for (const fieldId of this.timeoutIdMaps[cause].keys()) {
        pendingAsync.push({
          path: this.fieldNameFrom(fieldId),
          fieldId,
          cause,
          status: "debouncing",
        });
      }
    }

    for (const [fieldId, cause] of this.runningValidatorMap.entries()) {
      pendingAsync.push({
        path: this.fieldNameFrom(fieldId),
        fieldId,
        cause,
        status: "running",
      });
    }

    return {
      values,
      defaultValues,
      formMeta,
      fields,
      validators: {
        sync: {
          change: activeValidatorKeys(this.validators.change as Record<string, unknown>),
          blur: activeValidatorKeys(this.validators.blur as Record<string, unknown>),
        },
        async: {
          change: activeValidatorKeys(this.asyncValidators.change as Record<string, unknown>),
          blur: activeValidatorKeys(this.asyncValidators.blur as Record<string, unknown>),
        },
      },
      pendingAsync,
    };
  };

  _getDebugSnapshot = (): FormDebugSnapshot<TFormValues> => {
    return this._buildDebugSnapshot();
  };
}
