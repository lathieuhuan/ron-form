import {
  DEFAULT_CHANGE_CAUSE,
  DEFAULT_FORM_META,
  DEFAULT_META,
  ERROR_CAUSES,
  VALIDATION_CAUSES,
} from "./constants";
import { FieldControl } from "./FieldControl";
import type { FieldId } from "./FieldIdentityRegistry";
import type { AsyncValidationSpec, FormCoreOptions, ValidationSpec } from "./FormCore";
import { FormCore } from "./FormCore";
import { RunningValidatorMap } from "./RunningValidatorMap";
import type {
  AnyObject,
  ValueChangeData as ApiValueChangeData,
  DeepNames,
  DeepValue,
  FieldError,
  FieldErrors,
  FieldMeta,
  FieldState,
  FormApi,
  FormDebugSnapshot,
  Noop,
  SetFieldValueOptions,
  Updater,
  ValidateSyncOptions,
  ValidationCause,
  ValidationResult,
} from "./types";
import { cache } from "./utils/cache";
import { clone } from "./utils/clone";
import { collectFieldPaths } from "./utils/collectFieldPaths";
import { createSubject, type Observer, type Subject } from "./utils/createSubject";
import { entries, get, isPlainObject, keys, set, update } from "./utils/object";
import { Patcher } from "./utils/Patcher";
import { parseRawError } from "./utils/parseRawError";
import { parseWildcardDeepNames } from "./utils/parseWildcardDeepNames";
import { transformErrors } from "./utils/transformErrors";

type ValueChangeData<TFormValues, TKey extends DeepNames<TFormValues>> = Omit<
  ApiValueChangeData<TFormValues, TKey>,
  "form"
> & {
  form: FormControl<TFormValues>;
};

type ValueSubjects<TFormValues, TKey extends DeepNames<TFormValues>> = Map<
  TKey,
  Subject<ValueChangeData<TFormValues, TKey>>
>;

type ValueSubscribers<TFormValues> = {
  [key in DeepNames<TFormValues>]?: (props: ValueChangeData<TFormValues, key>) => void;
};

interface OnSubmitData<TFormValues> {
  values: TFormValues;
  form: FormControl<TFormValues>;
}

type AllFieldErrors<TFormValues> = Partial<
  Record<DeepNames<TFormValues>, FieldErrors<DeepNames<TFormValues>>>
>;

interface OnSubmitFailedData<TFormValues> {
  errors: AllFieldErrors<TFormValues>;
  form: FormControl<TFormValues>;
}

export interface FormControlOptions<TFormValues> extends FormCoreOptions<TFormValues> {
  valueSubscribers?: ValueSubscribers<TFormValues>;
  onSubmit?: (data: OnSubmitData<TFormValues>) => void;
  onSubmitFailed?: (data: OnSubmitFailedData<TFormValues>) => void;
}

export class FormControl<TFormValues>
  extends FormCore<TFormValues>
  implements FormApi<TFormValues>
{
  onSubmit?: FormControlOptions<TFormValues>["onSubmit"];
  onSubmitFailed?: FormControlOptions<TFormValues>["onSubmitFailed"];

  valueSubjects: ValueSubjects<TFormValues, DeepNames<TFormValues>> = new Map();
  fieldControls: Map<DeepNames<TFormValues>, FieldControl<TFormValues, any>> = new Map();
  unsubscribers: Noop[] = [];

  constructor(options: FormControlOptions<TFormValues> = {}) {
    super(options);

    this.onSubmit = options.onSubmit;
    this.onSubmitFailed = options.onSubmitFailed;

    const { valueSubscribers } = options;

    if (valueSubscribers) {
      for (const [name, subscriber] of entries(valueSubscribers)) {
        if (!subscriber) continue;

        const unsubscribe = this.subscribeFieldValue(name, subscriber);

        this.unsubscribers.push(unsubscribe);
      }
    }
  }

  getField = <TField extends DeepNames<TFormValues>>(
    name: TField,
  ): FieldControl<TFormValues, TField> => {
    let field = this.fieldControls.get(name);

    if (!field) {
      field = new FieldControl(this, name);
      this.fieldControls.set(name, field);
    }

    return field;
  };

  /**
   * @public
   */
  subscribeFieldValue = <TField extends DeepNames<TFormValues>>(
    name: TField,
    subscriber: Observer<ValueChangeData<TFormValues, TField>>,
  ) => {
    const subject = this.valueSubjects.get(name) || createSubject();

    this.valueSubjects.set(name, subject);

    return (subject as Subject<ValueChangeData<TFormValues, TField>>).subscribe(subscriber);
  };

  _runSyncValidator = <TField extends DeepNames<TFormValues>>(
    spec: ValidationSpec<TFormValues, TField>,
  ): FieldError<TField>[] => {
    if (spec.validator == null) return [];

    const startTime = this._hasDevObservers() ? performance.now() : null;
    const errors = transformErrors(spec.name, spec.cause, spec.validator(spec.value, this));

    this._emitDevEvent(() => ({
      type: "validation:sync",
      path: spec.name,
      cause: spec.cause,
      durationMs: startTime !== null ? Math.max(0, performance.now() - startTime) : 0,
      errorCount: errors.length,
      timestamp: Date.now(),
    }));

    return errors;
  };

  _validateSync = <TField extends DeepNames<TFormValues>>(
    spec: ValidationSpec<TFormValues, TField>,
    options: ValidateSyncOptions,
  ) => {
    const { cause, name } = spec;
    const metaPatcher = new Patcher(this.getFieldMeta(name));

    if (options.shouldBlur) {
      metaPatcher.set("isBlurred", true);
    }
    if (options.shouldTouch) {
      metaPatcher.set("isTouched", true);
    }
    if (options.shouldDirty) {
      metaPatcher.set("isDirty", true);
    }

    const errors = this._runSyncValidator(spec);
    const currentErrors = metaPatcher.value.errors;

    if (errors.length || currentErrors[cause].length) {
      metaPatcher.set("errors", {
        ...currentErrors,
        [cause]: errors,
      });
    }

    return metaPatcher.value;
  };

  /**
   * @public
   * @options Default: { shouldBlur: false, shouldTouch: true, shouldDirty: false }
   */
  validateSync = <TField extends DeepNames<TFormValues>>(
    name: TField,
    cause: ValidationCause,
    options: Partial<ValidateSyncOptions> = {},
  ): FieldError<TField>[] => {
    const { shouldBlur = false, shouldTouch = true, shouldDirty = false } = options;
    const validationSpec = this.validationSpec(cause, name);
    const meta = this._validateSync(validationSpec, {
      shouldBlur,
      shouldTouch,
      shouldDirty,
    });

    const updated = this.updateAndNotifyField(name, {
      meta,
    });

    if (updated) {
      this.syncMeta();
    }

    return meta.errors[cause] as FieldError<TField>[];
  };

  _runAsyncValidator = async <TField extends DeepNames<TFormValues>>(
    spec: AsyncValidationSpec<TFormValues, TField>,
  ): Promise<ValidationResult> => {
    if (spec.validator == null) return [];

    let result: ValidationResult;

    try {
      result = await spec.validator(spec.value, this);
    } catch (e) {
      result = parseRawError(e);
      this._emitDiagnostic(() => ({
        code: "ASYNC_VALIDATOR_THREW",
        severity: "warn",
        message: `Async "${spec.cause}" validator for field "${spec.name}" threw an error.`,
        path: spec.name,
        context: {
          path: spec.name,
          cause: spec.cause,
          error: e,
        },
      }));
    }

    return result;
  };

  _validateAsync = async <TField extends DeepNames<TFormValues>>(
    spec: AsyncValidationSpec<TFormValues, TField>,
    abortCtrl: AbortController,
  ): Promise<FieldError<TField>[]> => {
    const fieldId = this.fieldIdOf(spec.name);

    if (spec.validator == null || fieldId == null) {
      return [];
    }

    const { cause } = spec;
    const startTime = this._hasDevObservers() ? performance.now() : null;

    this.runningValidatorMap.add(fieldId, cause);

    this._emitDevEvent(() => ({
      type: "validation:async:start",
      path: spec.name,
      fieldId,
      cause,
      timestamp: Date.now(),
    }));

    const handleAbort = () => {
      this.runningValidatorMap.remove(fieldId, cause);

      const currentField = this.fieldNameFrom(fieldId);

      if (currentField == null) {
        return;
      }

      const { success, result } = update(
        this.getFieldMeta(currentField),
        "isValidating",
        this.runningValidatorMap.isAnyRunning(fieldId),
      );

      if (success) {
        this.updateAndNotifyField(currentField, {
          meta: result,
        });
        this.syncMeta();
      }
    };

    abortCtrl.signal.addEventListener("abort", handleAbort, { once: true });

    {
      // Turn on isValidating
      const { success, result } = update(this.getFieldMeta(spec.name), "isValidating", true);

      if (success) {
        this.updateAndNotifyField(spec.name, { meta: result });
      }
    }

    const result = await this._runAsyncValidator(spec);

    abortCtrl.signal.removeEventListener("abort", handleAbort);

    const currentField = this.fieldNameFrom(fieldId);

    if (abortCtrl.signal.aborted) {
      this._emitDevEvent(() => ({
        type: "validation:async:end",
        path: currentField ?? spec.name,
        fieldId,
        cause,
        durationMs: startTime !== null ? Math.max(0, performance.now() - startTime) : 0,
        errorCount: 0,
        discardedReason: "aborted",
        timestamp: Date.now(),
      }));
      return [];
    }

    if (currentField == null) {
      // Field is removed
      this.runningValidatorMap.remove(fieldId, cause);
      this._emitDevEvent(() => ({
        type: "validation:async:end",
        path: spec.name,
        fieldId,
        cause,
        durationMs: startTime !== null ? Math.max(0, performance.now() - startTime) : 0,
        errorCount: 0,
        discardedReason: "field-removed",
        timestamp: Date.now(),
      }));
      return [];
    }

    const errors = transformErrors(
      currentField,
      `${spec.cause}Async`,
      result,
    ) as FieldError<TField>[];

    this.runningValidatorMap.remove(fieldId, cause);

    const meta = this.getFieldMeta(currentField);

    const newErrors: FieldErrors<DeepNames<TFormValues>> = {
      ...meta.errors,
      [`${cause}Async`]: errors,
    };

    this.updateAndNotifyField(currentField, {
      meta: {
        ...meta,
        isValidating: this.runningValidatorMap.isAnyRunning(fieldId),
        errors: newErrors,
      },
    });

    this._emitDevEvent(() => ({
      type: "validation:async:end",
      path: currentField,
      fieldId,
      cause,
      durationMs: startTime !== null ? Math.max(0, performance.now() - startTime) : 0,
      errorCount: errors.length,
      timestamp: Date.now(),
    }));

    return errors;
  };

  cancelAsyncValidation = (cause: ValidationCause, fieldId: FieldId) => {
    const timeoutIds = this.timeoutIdMaps[cause];
    const abortCtrls = this.abortCtrlMaps[cause];

    const timeoutId = timeoutIds.get(fieldId);
    const abortCtrl = abortCtrls.get(fieldId);
    const hadPending =
      timeoutId !== undefined || (abortCtrl !== undefined && !abortCtrl.signal.aborted);

    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
      timeoutIds.delete(fieldId);
    }

    if (abortCtrl !== undefined) {
      abortCtrl.abort();
      abortCtrls.delete(fieldId);
    }

    if (hadPending) {
      this._emitDevEvent(() => ({
        type: "validation:async:cancelled",
        path: this.fieldNameFrom(fieldId),
        fieldId,
        cause,
        timestamp: Date.now(),
      }));
    }
  };

  /**
   * @public
   */
  validateAsync = async <TField extends DeepNames<TFormValues>>(
    name: TField,
    cause: ValidationCause,
  ): Promise<FieldError<TField>[]> => {
    const validationSpec = this.asyncValidationSpec(cause, name);
    const fieldId = this.fieldIdOf(name);

    if (fieldId == null) {
      return [];
    }

    this.cancelAsyncValidation(cause, fieldId);

    const abortCtrls = this.abortCtrlMaps[cause];
    const abortCtrl = new AbortController();

    abortCtrls.set(fieldId, abortCtrl);

    this.meta.set({ isValidating: true });

    const errors = await this._validateAsync(validationSpec, abortCtrl);

    if (abortCtrls.get(fieldId) === abortCtrl) {
      abortCtrls.delete(fieldId);
    }

    this.meta.set({
      isValidating: this.runningValidatorMap.isAnyRunning(),
    });

    return errors;
  };

  scheduleAsyncValidation = <TField extends DeepNames<TFormValues>>(
    spec: AsyncValidationSpec<TFormValues, TField>,
  ) => {
    const fieldId = this.fieldIdOf(spec.name);

    if (spec.validator == null || fieldId == null) {
      return null;
    }

    const { cause } = spec;
    const timeoutIds = this.timeoutIdMaps[cause];
    const abortCtrls = this.abortCtrlMaps[cause];

    this.cancelAsyncValidation(cause, fieldId);

    const abortCtrl = new AbortController();

    abortCtrls.set(fieldId, abortCtrl);

    const timeoutId = setTimeout(async () => {
      if (abortCtrl.signal.aborted) {
        return;
      }

      timeoutIds.delete(fieldId);

      this.meta.set({ isValidating: true });

      await this._validateAsync(spec, abortCtrl);

      if (abortCtrls.get(fieldId) === abortCtrl) {
        abortCtrls.delete(fieldId);
      }

      this.meta.set({
        isValidating: this.runningValidatorMap.isAnyRunning(),
      });
    }, this.asyncDebounceMs);

    timeoutIds.set(fieldId, timeoutId);

    this._emitDevEvent(() => ({
      type: "validation:async:scheduled",
      path: spec.name,
      fieldId,
      cause,
      debounceMs: this.asyncDebounceMs,
      timestamp: Date.now(),
    }));

    return {
      timeoutId,
      abortCtrl,
    };
  };

  /**
   * @public
   */
  setFieldValue = <TField extends DeepNames<TFormValues>>(
    name: TField,
    value: DeepValue<TFormValues, TField>,
    options: SetFieldValueOptions = {},
  ): boolean => {
    const clonedValue = isPlainObject(value) ? clone(value) : value;
    const oldValues = clone(this._values);

    const setResult = set(this._values as AnyObject, name, clonedValue);

    if (!setResult.ok) {
      this._emitDiagnostic(() => ({
        code: "SET_VALUE_FAILED",
        severity: "error",
        message: `Failed to set field "${name}" (${setResult.reason}).`,
        path: name,
        context: {
          path: name,
          reason: setResult.reason,
          ...(setResult.segment !== undefined ? { segment: setResult.segment } : {}),
          ...(setResult.cause !== undefined ? { cause: setResult.cause } : {}),
        },
      }));
      return false;
    }

    const {
      dontTouch = false,
      dontDirty = false,
      dontValidate = false,
      cause = DEFAULT_CHANGE_CAUSE,
    } = options;

    const oldFieldValue = get(oldValues, name);
    const replacesArray = Array.isArray(oldFieldValue) || Array.isArray(value);
    const arrayId = replacesArray
      ? this.fieldIdRegistry.prepareArray(
          name,
          this._values,
          Array.isArray(oldFieldValue) ? oldFieldValue.length : 0,
        )
      : null;

    const removedItemIds =
      arrayId != null
        ? this.fieldIdRegistry.replace(arrayId, Array.isArray(value) ? value.length : 0)
        : [];

    this._emitDevEvent(() => ({
      type: "field:value",
      path: name,
      oldValue: oldFieldValue,
      value: this.getFieldValue(name),
      cause,
      replacedArray: replacesArray,
      timestamp: Date.now(),
    }));

    // Remove old array items
    for (const removedItemId of removedItemIds) {
      this.clearFieldTreeState(removedItemId);
    }

    // TOCHECK
    const presentFields = new Set(collectFieldPaths(value, name, [name]));
    const notifiedFields = new Set<DeepNames<TFormValues>>(presentFields);

    if (replacesArray) {
      collectFieldPaths(oldFieldValue, name, [name]).forEach((subField) => {
        notifiedFields.add(subField as DeepNames<TFormValues>);
      });

      for (const subscribedField of [...this.fieldSubjects.keys(), ...this.valueSubjects.keys()]) {
        if (subscribedField === name || subscribedField.startsWith(`${name}.`)) {
          notifiedFields.add(subscribedField);
        }
      }
    }

    if (dontValidate) {
      for (const subField of notifiedFields) {
        const subFieldValue = this.getFieldValue(subField);
        const isPresent = presentFields.has(subField);

        if (isPresent) {
          const meta = this.getFieldMeta(subField);
          const newMeta: FieldMeta<TFormValues> = {
            ...meta,
            isTouched: dontTouch ? meta.isTouched : true,
            isDirty: dontDirty ? meta.isDirty : true,
            isValidating: false,
          };

          this.updateAndNotifyField(subField, {
            value: subFieldValue,
            meta: newMeta,
          });
        } else {
          this.fieldSubjects.get(subField)?.next({
            value: subFieldValue,
            meta: DEFAULT_META,
          });
        }

        this.valueSubjects.get(subField)?.next({
          value: subFieldValue,
          oldValue: get(oldValues, subField),
          form: this,
          cause,
        });
      }

      this.syncMeta();

      return true;
    }

    // ===== VALIDATE =====

    const asyncValidateSpecs: AsyncValidationSpec<TFormValues, DeepNames<TFormValues>>[] = [];

    // TOCHECK
    for (const subField of presentFields) {
      // TOCHECK
      const subFieldValue = this.getFieldValue(subField);

      const validationSpec = this.validationSpec("change", subField, subFieldValue);
      const meta = this._validateSync(validationSpec, {
        shouldBlur: false,
        shouldTouch: !dontTouch,
        shouldDirty: !dontDirty,
      });

      this.updateAndNotifyField(subField, {
        value: subFieldValue,
        meta,
      });

      this.valueSubjects.get(subField)?.next({
        value: subFieldValue,
        oldValue: get(oldValues, subField),
        form: this,
        cause,
      });

      // TODO add an option to validate async even if there are sync errors
      if (meta.errors.change.length > 0) {
        continue;
      }

      asyncValidateSpecs.push(this.asyncValidationSpec("change", subField, subFieldValue));
    }

    // TOCHECK
    for (const notifiedField of notifiedFields) {
      if (presentFields.has(notifiedField)) {
        continue;
      }

      const subFieldValue = this.getFieldValue(notifiedField);

      this.fieldSubjects.get(notifiedField)?.next({
        value: subFieldValue,
        meta: DEFAULT_META,
      });
      this.valueSubjects.get(notifiedField)?.next({
        value: subFieldValue,
        oldValue: get(oldValues, notifiedField),
        form: this,
        cause,
      });
    }
    // TOCHECK

    this.syncMeta();

    // ===== ASYNC VALIDATION =====

    for (const spec of asyncValidateSpecs) {
      this.scheduleAsyncValidation(spec);
    }

    return true;
  };

  /**
   * @public
   */
  setFieldMeta = <TField extends DeepNames<TFormValues>>(
    name: TField,
    updater: Updater<FieldMeta<TFormValues>>,
  ) => {
    const newMeta = typeof updater === "function" ? updater(this.getFieldMeta(name)) : updater;

    this.updateAndNotifyField(name, {
      meta: newMeta,
    });

    this.syncMeta();
  };

  /**
   * @public
   */
  isFieldError = <TField extends DeepNames<TFormValues>>(name: TField) => {
    const { errors } = this.getFieldMeta(name);

    return ERROR_CAUSES.some((cause) => {
      return errors[cause].length > 0;
    });
  };

  /**
   * @public
   */
  handleSubmit = () => {
    // TODO this also notify
    this.meta.set(({ submitCount }) => ({
      isTouched: true,
      submitCount: submitCount + 1,
    }));

    let isValid = true;

    const updateMap = new Map<
      DeepNames<TFormValues>,
      FieldState<TFormValues, DeepNames<TFormValues>>
    >();

    const updateField = (name: DeepNames<TFormValues>, cause: ValidationCause) => {
      const update = updateMap.get(name) || this.getFieldState(name);

      if (!update.meta.isTouched) {
        update.meta = {
          ...update.meta,
          isTouched: true,
        };
      }

      const validationSpec = this.validationSpec(cause, name);
      const errors = this._runSyncValidator(validationSpec);

      if (errors.length > 0) {
        isValid = false;

        update.meta = {
          ...update.meta,
          errors: {
            ...update.meta.errors,
            [cause]: errors,
          },
        };
      }

      updateMap.set(name, update);
    };

    for (const name of keys(this.validators.change)) {
      for (const subField of parseWildcardDeepNames<TFormValues>(name, this._values as AnyObject)) {
        updateField(subField, "change");
      }
    }

    for (const name of keys(this.validators.blur)) {
      for (const subField of parseWildcardDeepNames<TFormValues>(name, this._values as AnyObject)) {
        updateField(subField, "blur");
      }
    }

    for (const [name, update] of updateMap.entries()) {
      this.updateAndNotifyField(name, update);
    }

    this.syncMeta();

    const collectErrorMap = (): AllFieldErrors<TFormValues> => {
      const errors: AllFieldErrors<TFormValues> = {};

      for (const fieldId of this.fieldMetaMap.keys()) {
        const name = this.fieldNameFrom(fieldId);

        if (name == null) {
          continue;
        }

        if (this.isFieldError(name)) {
          // call `getFieldMeta` so we can fix mismatched error paths
          errors[name] = this.getFieldMeta(name).errors;
        }
      }

      return errors;
    };

    const submitErrors =
      !isValid && (this.onSubmitFailed || this._hasDevObservers()) ? collectErrorMap() : null;

    this._emitDevEvent(() => ({
      type: "form:submit",
      valid: isValid,
      submitCount: this.meta.get().submitCount,
      errorFields: submitErrors ? Object.keys(submitErrors) : [],
      timestamp: Date.now(),
    }));

    if (isValid) {
      this.onSubmit?.({
        values: clone(this._values),
        form: this,
      });
    } else if (submitErrors) {
      this.onSubmitFailed?.({
        errors: submitErrors,
        form: this,
      });
    }
  };

  /**
   * @public
   */
  reset = () => {
    const oldValues = clone(this._values);
    const cancelledEvents: Array<{
      cause: ValidationCause;
      fieldId: FieldId;
      path: string | null;
    }> = [];

    if (this._hasDevObservers()) {
      for (const cause of VALIDATION_CAUSES) {
        const cancelledFieldIds = new Set<FieldId>();

        for (const fieldId of this.timeoutIdMaps[cause].keys()) {
          cancelledFieldIds.add(fieldId);
        }

        for (const [fieldId, abortCtrl] of this.abortCtrlMaps[cause]) {
          if (!abortCtrl.signal.aborted) {
            cancelledFieldIds.add(fieldId);
          }
        }

        for (const fieldId of cancelledFieldIds) {
          cancelledEvents.push({
            cause,
            fieldId,
            path: this.fieldNameFrom(fieldId),
          });
        }
      }
    }

    this._values = clone(this._defaultValues);

    for (const cause of VALIDATION_CAUSES) {
      const timeoutIds = this.timeoutIdMaps[cause];
      const abortCtrls = this.abortCtrlMaps[cause];

      for (const timeoutId of timeoutIds.values()) {
        clearTimeout(timeoutId);
      }

      for (const abortCtrl of abortCtrls.values()) {
        abortCtrl.abort();
      }

      timeoutIds.clear();
      abortCtrls.clear();
    }

    for (const cancelled of cancelledEvents) {
      this._emitDevEvent(() => ({
        type: "validation:async:cancelled",
        path: cancelled.path,
        fieldId: cancelled.fieldId,
        cause: cancelled.cause,
        timestamp: Date.now(),
      }));
    }

    this.runningValidatorMap = new RunningValidatorMap();

    this.fieldMetaMap.clear();
    this.fieldIdRegistry.clear();

    for (const name of this.fieldControls.keys()) {
      const hasFieldSubscribers = (this.fieldSubjects.get(name)?.observers.length ?? 0) > 0;
      const hasValueSubscribers = (this.valueSubjects.get(name)?.observers.length ?? 0) > 0;

      if (!hasFieldSubscribers && !hasValueSubscribers) {
        this.fieldControls.delete(name);
      }
    }

    const values = cache((name: DeepNames<TFormValues>) => this.getFieldValue(name));

    for (const [name, subject] of this.fieldSubjects.entries()) {
      subject.next({
        value: values.get(name),
        meta: this.getFieldMeta(name),
      });
    }

    for (const [name, subject] of this.valueSubjects.entries()) {
      subject.next({
        value: values.get(name),
        oldValue: get(oldValues, name),
        form: this,
        cause: DEFAULT_CHANGE_CAUSE,
      });
    }

    this.meta.set(DEFAULT_FORM_META);

    this._emitDevEvent(() => ({
      type: "form:reset",
      timestamp: Date.now(),
    }));
  };

  override _getDebugSnapshot = (): FormDebugSnapshot<TFormValues> => {
    const subscribedValuePaths: DeepNames<TFormValues>[] = [];

    for (const [path, subject] of this.valueSubjects.entries()) {
      if (subject.observers.length > 0) {
        subscribedValuePaths.push(path);
      }
    }

    return this._buildDebugSnapshot(
      subscribedValuePaths,
      (path) => this.valueSubjects.get(path)?.observers.length ?? 0,
    );
  };
}
