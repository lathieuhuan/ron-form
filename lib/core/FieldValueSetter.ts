import { DEFAULT_CHANGE_CAUSE, DEFAULT_META } from "./constants";
import type { FormControl } from "./FormControl";
import type { AsyncValidationSpec } from "./FormCore";
import type {
  AnyObject,
  ChangeCause,
  DeepNames,
  DeepValue,
  FieldId,
  SetFieldValueOptions,
} from "./types";
import { clone } from "./utils/clone";
import { collectFieldPaths } from "./utils/collectFieldPaths";
import { newPatcher } from "./utils/newPatcher";
import { get, isPlainObject, set } from "./utils/object";

type ValueKind = "leaf" | "object" | "array";

type ResolvedSetFieldValueOptions = {
  dontTouch: boolean;
  dontDirty: boolean;
  dontValidate: boolean;
  cause: ChangeCause;
};

type ReconcileState<TFormValues> = {
  fieldsToUpdate: Set<DeepNames<TFormValues>>;
  removedArrayFields: Set<DeepNames<TFormValues>>;
  removedItemIds: FieldId[];
  replacedArray: boolean;
};

const arrayIndexRegex = /^\d+$/;

const hasOwnProp = Object.prototype.hasOwnProperty;

function hasOwn(obj: AnyObject, key: string): boolean {
  return hasOwnProp.call(obj, key);
}

function getValueKind(value: unknown): ValueKind {
  if (Array.isArray(value)) {
    return "array";
  }
  if (isPlainObject(value)) {
    return "object";
  }

  return "leaf";
}

function getSubFieldValue(rootValue: unknown, rootPath: string, subPath: string): unknown {
  if (subPath === rootPath) {
    return rootValue;
  }

  return get(rootValue, subPath.slice(rootPath.length + 1));
}

export class FieldValueSetter<TFormValues> {
  constructor(private form: FormControl<TFormValues>) {}

  set = <TField extends DeepNames<TFormValues>>(
    name: TField,
    value: DeepValue<TFormValues, TField>,
    options: SetFieldValueOptions = {},
  ): boolean => {
    const oldFieldValue = this.form.getFieldValue(name);
    const oldKind = getValueKind(oldFieldValue);
    const newKind = getValueKind(value);
    const resolvedOptions: ResolvedSetFieldValueOptions = {
      dontTouch: options.dontTouch ?? false,
      dontDirty: options.dontDirty ?? false,
      dontValidate: options.dontValidate ?? false,
      cause: options.cause ?? DEFAULT_CHANGE_CAUSE,
    };

    if (oldKind === "leaf" && newKind === "leaf") {
      return this.setLeaf(name, value, oldFieldValue, resolvedOptions);
    }

    return this.setBranch(name, value, oldFieldValue, resolvedOptions);
  };

  private writeValue = <TField extends DeepNames<TFormValues>>(
    name: TField,
    value: DeepValue<TFormValues, TField>,
  ): boolean => {
    const setResult = set(this.form._values as AnyObject, name, value);

    if (!setResult.ok) {
      this.form._emitDiagnostic(() => ({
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

    return true;
  };

  private setLeaf = <TField extends DeepNames<TFormValues>>(
    name: TField,
    value: DeepValue<TFormValues, TField>,
    oldFieldValue: DeepValue<TFormValues, TField>,
    options: ResolvedSetFieldValueOptions,
  ): boolean => {
    if (!this.writeValue(name, value)) {
      return false;
    }

    this.form._emitDevEvent(() => ({
      type: "field:value",
      path: name,
      oldValue: oldFieldValue,
      value: this.form.getFieldValue(name),
      cause: options.cause,
      replacedArray: false,
      timestamp: Date.now(),
    }));

    const asyncSpec = this.applyFieldUpdate(name, oldFieldValue, options);

    this.form.syncMeta();

    if (asyncSpec != null) {
      this.form.scheduleAsyncValidation(asyncSpec);
    }

    return true;
  };

  private setBranch = <TField extends DeepNames<TFormValues>>(
    name: TField,
    value: DeepValue<TFormValues, TField>,
    oldFieldValue: DeepValue<TFormValues, TField>,
    options: ResolvedSetFieldValueOptions,
  ): boolean => {
    const clonedValue = clone(value);
    const oldFieldSnapshot = clone(oldFieldValue);

    if (!this.writeValue(name, clonedValue)) {
      return false;
    }

    const { fieldsToUpdate, removedArrayFields, removedItemIds, replacedArray } =
      this.reconcileBranch(name, oldFieldSnapshot, clonedValue);

    this.form._emitDevEvent(() => ({
      type: "field:value",
      path: name,
      oldValue: oldFieldSnapshot,
      value: this.form.getFieldValue(name),
      cause: options.cause,
      replacedArray,
      timestamp: Date.now(),
    }));

    for (const removedItemId of removedItemIds) {
      this.form.clearFieldTreeState(removedItemId);
    }

    const asyncValidateSpecs: AsyncValidationSpec<TFormValues, DeepNames<TFormValues>>[] = [];

    for (const subField of fieldsToUpdate) {
      const oldSubValue = getSubFieldValue(oldFieldSnapshot, name, subField);
      const asyncSpec = this.applyFieldUpdate(subField, oldSubValue, options);

      if (asyncSpec != null) {
        asyncValidateSpecs.push(asyncSpec);
      }
    }

    for (const removedField of removedArrayFields) {
      const oldSubValue = getSubFieldValue(oldFieldSnapshot, name, removedField);

      this.notifyRemovedField(removedField, oldSubValue, options.cause);
    }

    this.form.syncMeta();

    for (const spec of asyncValidateSpecs) {
      this.form.scheduleAsyncValidation(spec);
    }

    return true;
  };

  private reconcileBranch = (
    rootPath: DeepNames<TFormValues>,
    oldRootValue: unknown,
    newRootValue: unknown,
  ): ReconcileState<TFormValues> => {
    const state: ReconcileState<TFormValues> = {
      fieldsToUpdate: new Set(),
      removedArrayFields: new Set(),
      removedItemIds: [],
      replacedArray: false,
    };

    this.reconcileNode(rootPath, oldRootValue, newRootValue, state);

    return state;
  };

  private reconcileNode = (
    path: DeepNames<TFormValues>,
    oldVal: unknown,
    newVal: unknown,
    state: ReconcileState<TFormValues>,
  ): void => {
    state.fieldsToUpdate.add(path);

    const oldKind = getValueKind(oldVal);
    const newKind = getValueKind(newVal);

    if (oldKind === "array" || newKind === "array") {
      this.reconcileArrayNode(path, oldVal, oldKind, newVal, newKind, state);
      return;
    }

    if (oldKind === "object" && newKind === "object") {
      const oldObj = oldVal as AnyObject;
      const newObj = newVal as AnyObject;

      for (const key of Object.keys(newObj)) {
        this.reconcileNode(
          `${path}.${key}` as DeepNames<TFormValues>,
          oldObj[key],
          newObj[key],
          state,
        );
      }

      for (const key of Object.keys(oldObj)) {
        if (!hasOwn(newObj, key)) {
          this.reconcileNode(
            `${path}.${key}` as DeepNames<TFormValues>,
            oldObj[key],
            undefined,
            state,
          );
        }
      }
      return;
    }

    if (newKind === "object") {
      const newObj = newVal as AnyObject;

      for (const key of Object.keys(newObj)) {
        this.reconcileNode(
          `${path}.${key}` as DeepNames<TFormValues>,
          undefined,
          newObj[key],
          state,
        );
      }
      return;
    }

    if (oldKind === "object") {
      const oldObj = oldVal as AnyObject;

      for (const key of Object.keys(oldObj)) {
        this.reconcileNode(
          `${path}.${key}` as DeepNames<TFormValues>,
          oldObj[key],
          undefined,
          state,
        );
      }
    }
  };

  private reconcileArrayNode = (
    path: DeepNames<TFormValues>,
    oldVal: unknown,
    oldKind: ValueKind,
    newVal: unknown,
    newKind: ValueKind,
    state: ReconcileState<TFormValues>,
  ): void => {
    const arrayId = this.form.fieldIdRegistry.toFieldId(path, this.form._values);
    const nextLength = newKind === "array" ? (newVal as unknown[]).length : 0;

    if (arrayId != null) {
      state.removedItemIds.push(...this.form.fieldIdRegistry.replace(arrayId, nextLength));
    }

    state.replacedArray = true;

    if (newKind === "array") {
      for (const subPath of collectFieldPaths(newVal, path)) {
        state.fieldsToUpdate.add(subPath as DeepNames<TFormValues>);
      }
    } else if (newKind === "object") {
      const newObj = newVal as AnyObject;

      for (const key of Object.keys(newObj)) {
        this.reconcileNode(
          `${path}.${key}` as DeepNames<TFormValues>,
          undefined,
          newObj[key],
          state,
        );
      }
    }

    if (oldKind === "array") {
      for (const subPath of collectFieldPaths(oldVal, path)) {
        const typedPath = subPath as DeepNames<TFormValues>;

        if (!state.fieldsToUpdate.has(typedPath)) {
          state.removedArrayFields.add(typedPath);
        }
      }
    } else if (oldKind === "object") {
      const oldObj = oldVal as AnyObject;

      for (const key of Object.keys(oldObj)) {
        const subPath = `${path}.${key}` as DeepNames<TFormValues>;

        if (newKind === "array" && arrayIndexRegex.test(key)) {
          if (Number(key) >= nextLength) {
            if (!state.fieldsToUpdate.has(subPath)) {
              state.removedArrayFields.add(subPath);
            }
            for (const descendant of collectFieldPaths(oldObj[key], subPath)) {
              const typedDescendant = descendant as DeepNames<TFormValues>;

              if (!state.fieldsToUpdate.has(typedDescendant)) {
                state.removedArrayFields.add(typedDescendant);
              }
            }
          }
          continue;
        }

        this.reconcileNode(subPath, oldObj[key], undefined, state);
      }
    }

    this.form.subscribedPaths.collectSubtree(path, state.removedArrayFields, {
      exclude: state.fieldsToUpdate,
    });
  };

  private applyFieldUpdate = (
    subField: DeepNames<TFormValues>,
    oldValue: unknown,
    options: ResolvedSetFieldValueOptions,
  ): AsyncValidationSpec<TFormValues, DeepNames<TFormValues>> | null => {
    const subFieldValue = this.form.getFieldValue(subField);

    if (options.dontValidate) {
      const fieldId = this.form.fieldIdOf(subField);

      if (fieldId != null) {
        this.form.cancelAsyncValidation("change", fieldId);
      }

      const metaPatcher = newPatcher(this.form.getFieldMeta(subField));

      if (!options.dontTouch) {
        metaPatcher.set("isTouched", true);
      }
      if (!options.dontDirty) {
        metaPatcher.set("isDirty", true);
      }

      this.form.updateAndNotifyFieldMeta(subField, metaPatcher.current);

      this.form.valueSubjects.get(subField)?.next({
        value: subFieldValue,
        oldValue: oldValue as DeepValue<TFormValues, DeepNames<TFormValues>>,
        form: this.form,
        cause: options.cause,
      });

      return null;
    }

    const validationSpec = this.form.validationSpec("change", subField, subFieldValue);
    const meta = this.form._validateSync(validationSpec, {
      shouldBlur: false,
      shouldTouch: !options.dontTouch,
      shouldDirty: !options.dontDirty,
    });

    this.form.updateAndNotifyFieldMeta(subField, meta);

    this.form.valueSubjects.get(subField)?.next({
      value: subFieldValue,
      oldValue: oldValue as DeepValue<TFormValues, DeepNames<TFormValues>>,
      form: this.form,
      cause: options.cause,
    });

    // TODO add an option to validate async even if there are sync errors
    if (meta.errors.change.length > 0) {
      const fieldId = this.form.fieldIdOf(subField);

      if (fieldId != null) {
        this.form.cancelAsyncValidation("change", fieldId);
      }
      return null;
    }

    return this.form.asyncValidationSpec("change", subField, subFieldValue);
  };

  private notifyRemovedField = (
    removedField: DeepNames<TFormValues>,
    oldValue: unknown,
    cause: ChangeCause,
  ) => {
    const subFieldValue = this.form.getFieldValue(removedField);

    this.form.metaSubjects.get(removedField)?.next(DEFAULT_META);
    this.form.valueSubjects.get(removedField)?.next({
      value: subFieldValue,
      oldValue: oldValue as DeepValue<TFormValues, DeepNames<TFormValues>>,
      form: this.form,
      cause,
    });
  };
}
