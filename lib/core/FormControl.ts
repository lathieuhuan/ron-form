import {
  DEFAULT_CHANGE_CAUSE,
  DEFAULT_FORM_META,
  ERROR_CAUSES,
  VALIDATION_CAUSES,
} from "./constants";
import { FieldArrayControl, type FieldArrayControlOptions } from "./FieldArrayControl";
import { FieldControl } from "./FieldControl";
import { FieldValueSetter } from "./FieldValueSetter";
import type { AsyncValidationSpec, FormCoreOptions, ValidationSpec } from "./FormCore";
import { FormCore } from "./FormCore";
import { RunningValidatorMap } from "./RunningValidatorMap";
import type {
  AnyObject,
  DeepNames,
  DeepValue,
  FieldError,
  FieldErrors,
  FieldId,
  FieldMeta,
  FormApi,
  SetFieldValueOptions,
  Updater,
  ValidateSyncOptions,
  ValidationCause,
  ValidationResult,
} from "./types";
import { clone } from "./utils/clone";
import { newPatcher } from "./utils/newPatcher";
import { get, keys, update } from "./utils/object";
import { parseRawError } from "./utils/parseRawError";
import { parseWildcardDeepNames } from "./utils/parseWildcardDeepNames";
import { transformErrors } from "./utils/transformErrors";

type OnSubmitData<TFormValues> = {
  values: TFormValues;
  form: FormControl<TFormValues>;
};

type AllFieldErrors<TFormValues> = Partial<
  Record<DeepNames<TFormValues>, FieldErrors<DeepNames<TFormValues>>>
>;

type OnSubmitFailedData<TFormValues> = {
  errors: AllFieldErrors<TFormValues>;
  form: FormControl<TFormValues>;
};

export interface FormControlOptions<TFormValues> extends FormCoreOptions<TFormValues> {
  onSubmit?: (data: OnSubmitData<TFormValues>) => void;
  onSubmitFailed?: (data: OnSubmitFailedData<TFormValues>) => void;
}

export class FormControl<TFormValues>
  extends FormCore<TFormValues>
  implements FormApi<TFormValues>
{
  private fieldValueSetter = new FieldValueSetter(this);

  fieldControls: Map<DeepNames<TFormValues>, FieldControl<TFormValues, any>> = new Map();

  onSubmit?: FormControlOptions<TFormValues>["onSubmit"];
  onSubmitFailed?: FormControlOptions<TFormValues>["onSubmitFailed"];

  constructor(options: FormControlOptions<TFormValues> = {}) {
    super(options);

    this.onSubmit = options.onSubmit;
    this.onSubmitFailed = options.onSubmitFailed;
  }

  /**
   * @public
   */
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
  getFieldArray = <TField extends DeepNames<TFormValues>>(
    name: TField,
    options?: FieldArrayControlOptions,
  ): FieldArrayControl<TFormValues, TField> => {
    return new FieldArrayControl(name, this, options);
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
    const metaPatcher = newPatcher(this.getFieldMeta(name));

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
    const currentErrors = metaPatcher.current.errors;

    if (errors.length || currentErrors[cause].length) {
      metaPatcher.set("errors", {
        ...currentErrors,
        [cause]: errors,
      });
    }

    return metaPatcher.current;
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

    const updated = this.updateAndNotifyFieldMeta(name, meta);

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
        this.updateAndNotifyFieldMeta(currentField, result);
        this.syncMeta();
      }
    };

    abortCtrl.signal.addEventListener("abort", handleAbort, { once: true });

    {
      // Turn on isValidating
      const { success, result } = update(this.getFieldMeta(spec.name), "isValidating", true);

      if (success) {
        this.updateAndNotifyFieldMeta(spec.name, result);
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

    this.updateAndNotifyFieldMeta(currentField, {
      ...meta,
      isValidating: this.runningValidatorMap.isAnyRunning(fieldId),
      errors: newErrors,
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
    return this.fieldValueSetter.set(name, value, options);
  };

  /**
   * @public
   */
  setFieldMeta = <TField extends DeepNames<TFormValues>>(
    name: TField,
    updater: Updater<FieldMeta<TFormValues>>,
  ) => {
    const newMeta = typeof updater === "function" ? updater(this.getFieldMeta(name)) : updater;

    this.updateAndNotifyFieldMeta(name, newMeta);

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
    const updateMap = new Map<DeepNames<TFormValues>, FieldMeta<TFormValues>>();

    const updateField = (name: DeepNames<TFormValues>, cause: ValidationCause) => {
      const metaPatcher = newPatcher(updateMap.get(name) ?? this.getFieldMeta(name));

      metaPatcher.set("isTouched", true);

      const errors = this._runSyncValidator(this.validationSpec(cause, name));
      const currentErrors = metaPatcher.current.errors;

      if (errors.length > 0 || currentErrors[cause].length > 0) {
        metaPatcher.set("errors", {
          ...currentErrors,
          [cause]: errors,
        });
      }

      updateMap.set(name, metaPatcher.current);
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

    for (const [name, meta] of updateMap.entries()) {
      this.updateAndNotifyFieldMeta(name, meta);
    }

    this.syncMeta({
      isTouched: true,
      submitCount: this.meta.get().submitCount + 1,
    });

    const submitErrors: AllFieldErrors<TFormValues> = {};
    let hasErrors = false;

    for (const [fieldId, meta] of this.fieldMetaMap.entries()) {
      if (!ERROR_CAUSES.some((cause) => meta.errors[cause].length > 0)) {
        continue;
      }

      const name = this.fieldNameFrom(fieldId);

      if (name == null) {
        continue;
      }

      // call `getFieldMeta` so that we can fix mismatched error paths
      submitErrors[name] = this.getFieldMeta(name).errors;
      hasErrors = true;
    }

    const isValid = !hasErrors;

    this._emitDevEvent(() => ({
      type: "form:submit",
      valid: isValid,
      submitCount: this.meta.get().submitCount,
      errorFields: isValid ? [] : Object.keys(submitErrors),
      timestamp: Date.now(),
    }));

    if (isValid) {
      this.onSubmit?.({
        values: clone(this._values),
        form: this,
      });
    } else {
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
      const hasMetaSubscribers = (this.metaSubjects.get(name)?.observers.length ?? 0) > 0;
      const hasValueSubscribers = (this.valueSubjects.get(name)?.observers.length ?? 0) > 0;

      if (!hasMetaSubscribers && !hasValueSubscribers) {
        this.fieldControls.delete(name);
      }
    }

    for (const [name, subject] of this.metaSubjects.entries()) {
      subject.next(this.getFieldMeta(name));
    }

    for (const [name, subject] of this.valueSubjects.entries()) {
      subject.next({
        value: this.getFieldValue(name),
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
}
