import { DEFAULT_META, ERROR_CAUSES, VALIDATION_CAUSES } from "./constants";
import { FieldIdentityRegistry } from "./FieldIdentityRegistry";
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
  FieldId,
  FieldMeta,
  FormAsyncValidators,
  FormDebugSnapshot,
  FormDevEvent,
  FormDiagnostic,
  FormDiagnosticInput,
  FormMeta,
  FormValidators,
  Noop,
  ValidationCause,
  Validator,
  ValidatorMap,
  ValueChangeData,
  ValueSubscribers,
} from "./types";
import { clone } from "./utils/clone";
import { collectFieldPaths } from "./utils/collectFieldPaths";
import { createSubject, type Observer, type Subject } from "./utils/createSubject";
import { newPatcher } from "./utils/newPatcher";
import { entries, get } from "./utils/object";
import { PathTrie } from "./utils/PathTrie";
import { toWildCardDeepName } from "./utils/toWildCardDeepName";

type ValueSubjects<TFormValues> = Map<
  DeepNames<TFormValues>,
  Subject<ValueChangeData<TFormValues, DeepNames<TFormValues>>>
>;

type MetaSubjects<TFormValues> = Map<DeepNames<TFormValues>, Subject<FieldMeta<TFormValues>>>;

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
  valueSubscribers?: ValueSubscribers<TFormValues>;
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
  valueSubjects: ValueSubjects<TFormValues> = new Map();
  metaSubjects: MetaSubjects<TFormValues> = new Map();
  unsubscribers: Noop[] = [];

  fieldIdRegistry = new FieldIdentityRegistry<TFormValues>();
  subscribedPaths = new PathTrie<DeepNames<TFormValues>>();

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

  _devBus: Subject<FormDevEvent> = createSubject<FormDevEvent>();

  constructor({
    defaultValues,
    valueSubscribers,
    changeValidators,
    changeAsyncValidators,
    blurValidators,
    blurAsyncValidators,
    asyncDebounceMs = 300,
  }: FormCoreOptions<TFormValues> = {}) {
    this._defaultValues = defaultValues !== undefined ? clone(defaultValues) : ({} as TFormValues);
    this._values = clone(this._defaultValues);

    if (valueSubscribers) {
      for (const [name, subscriber] of entries(valueSubscribers)) {
        if (!subscriber) continue;

        const unsubscribe = this.subscribeFieldValue(name, subscriber);

        this.unsubscribers.push(unsubscribe);
      }
    }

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

    const errorPatcher = newPatcher(meta.errors);

    for (const cause of ERROR_CAUSES) {
      const currentErrors = meta.errors[cause];

      if (currentErrors.length === 0 || currentErrors.every((error) => error.path === name)) {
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
      errors: errorPatcher.current,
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
  subscribeFieldMeta = <TName extends DeepNames<TFormValues>>(
    key: TName,
    subscriber: Observer<FieldMeta<TFormValues>>,
  ) => {
    const subject = this.metaSubjects.get(key) || createSubject();

    this.metaSubjects.set(key, subject);
    this.subscribedPaths.add(key);

    const unsubscribe = subject.subscribe(subscriber);
    let active = true;

    return () => {
      if (!active) {
        return;
      }

      active = false;
      unsubscribe();
      this.subscribedPaths.remove(key);

      if (subject.observers.length === 0 && this.metaSubjects.get(key) === subject) {
        this.metaSubjects.delete(key);
      }
    };
  };

  /**
   * @public
   */
  subscribeFieldValue = <TName extends DeepNames<TFormValues>>(
    name: TName,
    subscriber: Observer<ValueChangeData<TFormValues, TName>>,
  ) => {
    const subject = this.valueSubjects.get(name) || createSubject();

    this.valueSubjects.set(name, subject);
    this.subscribedPaths.add(name);

    const unsubscribe = (subject as Subject<ValueChangeData<TFormValues, TName>>).subscribe(
      subscriber,
    );
    let active = true;

    return () => {
      if (!active) {
        return;
      }

      active = false;
      unsubscribe();
      this.subscribedPaths.remove(name);

      if (subject.observers.length === 0 && this.valueSubjects.get(name) === subject) {
        this.valueSubjects.delete(name);
      }
    };
  };

  /**
   * If `meta` is the same reference as the current one,
   * this method will short circuit and return `false`.
   * Otherwise, it persists `meta`, notifies `metaSubjects`, and returns `true`.
   */
  updateAndNotifyFieldMeta = <TName extends DeepNames<TFormValues>>(
    name: TName,
    meta: FieldMeta<TFormValues>,
  ): boolean => {
    const currentMeta = this.getFieldMeta(name);

    if (meta === currentMeta) {
      this._emitDevEvent(() => ({
        type: "field:notify:skipped",
        path: name,
        reason: "unchanged",
        timestamp: Date.now(),
      }));
      return false;
    }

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

    this._emitDevEvent(() => ({
      type: "field:meta",
      path: name,
      fieldId,
      prevMeta: currentMeta,
      nextMeta: meta,
      timestamp: Date.now(),
    }));

    this.metaSubjects.get(name)?.next(meta);

    return true;
  };

  syncMeta = (extra?: Partial<FormMeta>) => {
    let isBlurred = false;
    let isTouched = this.meta.get().submitCount > 0;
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
      ...extra,
    });
  };

  _getDebugSnapshot = (): FormDebugSnapshot<TFormValues> => {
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

    for (const [path, subject] of this.metaSubjects.entries()) {
      if (subject.observers.length > 0) {
        pathSet.add(path);
      }
    }

    for (const [path, subject] of this.valueSubjects.entries()) {
      if (subject.observers.length > 0) {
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
        metaSubscriberCount: this.metaSubjects.get(path)?.observers.length ?? 0,
        valueSubscriberCount: this.valueSubjects.get(path)?.observers.length ?? 0,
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
}
