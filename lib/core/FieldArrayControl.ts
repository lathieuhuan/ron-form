import { DEFAULT_CHANGE_CAUSE } from "./constants";
import { EMPTY_ITEM_IDS } from "./FieldIdentityRegistry";
import type { FormControl } from "./FormControl";
import type {
  AnyObject,
  ArrayOperation,
  ArrayUpdateOptions,
  ChangeCause,
  DeepItemValue,
  DeepNames,
  DeepValue,
  FieldArrayApi,
  FieldArrayOptions,
  FieldId,
  FormFieldArrayEvent,
} from "./types";
import { clone } from "./utils/clone";
import { collectFieldPaths } from "./utils/collectFieldPaths";
import { get, set } from "./utils/object";

type ArrayIdentityMutation<TItemValue> =
  | { type: "insert"; index: number; value: TItemValue }
  | { type: "remove"; index: number }
  | { type: "move"; fromIndex: number; toIndex: number }
  | { type: "swap"; indexA: number; indexB: number };

export type FieldArrayControlOptions = FieldArrayOptions;

export class FieldArrayControl<
  TFormValues,
  TName extends DeepNames<TFormValues>,
  TItemValue = DeepItemValue<TFormValues, TName>,
> implements FieldArrayApi<TFormValues, TName, TItemValue>
{
  defaultChangeCause: ChangeCause;

  constructor(
    public name: TName,
    public form: FormControl<TFormValues>,
    options?: FieldArrayControlOptions,
  ) {
    this.defaultChangeCause = options?.defaultChangeCause ?? DEFAULT_CHANGE_CAUSE;
  }

  isArrayValue = (value: unknown): value is TItemValue[] => {
    return Array.isArray(value);
  };

  private resolveArrayValue = (operation: ArrayOperation | "read"): TItemValue[] | null => {
    let value = this.form.getFieldValue(this.name);

    if (value == null) {
      value = [] as DeepValue<TFormValues, TName>;
    }

    if (!this.isArrayValue(value)) {
      const actualType = typeof value;

      this.form._emitDiagnostic(() => ({
        code: "ARRAY_TARGET_NOT_ARRAY",
        severity: "error",
        message: `Field "${this.name}" is expected to be an array for "${operation}", but got ${actualType}.`,
        path: this.name,
        context: {
          path: this.name,
          operation,
          actualType,
        },
      }));
      return null;
    }

    return value;
  };

  get resolvedValue(): TItemValue[] | null {
    return this.resolveArrayValue("read");
  }

  getValue() {
    return this.form.getFieldValue(this.name) as TItemValue[];
  }

  /**
   * @public
   */
  getItemId = ((index: number, defaultId?: string): string | null => {
    const { fieldIdRegistry, _values } = this.form;

    fieldIdRegistry.assertValidFieldPath(this.name);

    const value = this.getValue();

    if (!this.isArrayValue(value)) {
      return defaultId ?? null;
    }

    if (!Number.isInteger(index) || index < 0 || index >= value.length) {
      return defaultId ?? null;
    }

    const arrayId = fieldIdRegistry.toFieldId(this.name, _values);

    if (arrayId == null) {
      return defaultId ?? null;
    }

    const itemIds = fieldIdRegistry.ensureItemIds(arrayId, value.length);

    return itemIds[index];
  }) as FieldArrayApi<TFormValues, TName, TItemValue>["getItemId"];

  /**
   * @public
   */
  getItemIds = (): readonly string[] => {
    const { fieldIdRegistry, _values } = this.form;

    fieldIdRegistry.assertValidFieldPath(this.name);

    const value = this.getValue();

    if (!this.isArrayValue(value) || value.length === 0) {
      return EMPTY_ITEM_IDS;
    }

    const arrayId = fieldIdRegistry.toFieldId(this.name, _values);

    if (arrayId == null) {
      return EMPTY_ITEM_IDS;
    }

    const itemIds = fieldIdRegistry.ensureItemIds(arrayId, value.length);

    return itemIds.length === value.length
      ? itemIds
      : Object.freeze(itemIds.slice(0, value.length));
  };

  update = (
    newValue: TItemValue[],
    oldValue: TItemValue[],
    mutation: ArrayIdentityMutation<TItemValue>,
    options: ArrayUpdateOptions,
  ): TItemValue[] | null => {
    const { form } = this;
    const oldValues = clone(form._values);
    const arrayId = form.fieldIdRegistry.prepareArray(this.name, form._values, oldValue.length);

    if (arrayId == null) {
      return null;
    }

    const setResult = set(form._values as AnyObject, this.name, newValue);

    if (!setResult.ok) {
      form._emitDiagnostic(() => ({
        code: "SET_VALUE_FAILED",
        severity: "error",
        message: `Failed to set array field "${this.name}" (${setResult.reason}).`,
        path: this.name,
        context: {
          path: this.name,
          reason: setResult.reason,
          ...(setResult.segment !== undefined ? { segment: setResult.segment } : {}),
          ...(setResult.cause !== undefined ? { cause: setResult.cause } : {}),
        },
      }));
      return null;
    }

    const removedItemKey = this.updateIdentity(arrayId, mutation);

    form._emitDevEvent(() => this.createArrayEvent(mutation, oldValue.length, newValue.length));

    if (removedItemKey != null) {
      form.clearFieldTreeState(removedItemKey);
    }

    const { dontValidate = false, cause = this.defaultChangeCause } = options;
    const notifiedNames = this.collectAffectedFields(oldValue, newValue, mutation);

    if (dontValidate) {
      form.cancelAsyncValidation("change", arrayId);
      notifiedNames.add(this.name);
    }

    for (const name of notifiedNames) {
      // Array mutations (insert/remove/move/swap) remap affected index paths to
      // different FieldIds (or removed items -> DEFAULT_META) without mutating
      // individual fieldMetaMap entries, so path-keyed meta subscribers must be
      // notified with the meta now resolved at each path.
      form.metaSubjects.get(name)?.next(form.getFieldMeta(name));

      form.valueSubjects.get(name)?.next({
        value: form.getFieldValue(name),
        oldValue: get(oldValues, name),
        form,
        cause,
      });
    }

    if (dontValidate) {
      form.syncMeta();

      return newValue;
    }

    const validationSpec = form.validationSpec("change", this.name);
    const meta = form._validateSync(validationSpec, {
      shouldBlur: false,
      shouldTouch: true,
      shouldDirty: true,
    });

    form.updateAndNotifyFieldMeta(this.name, meta);

    form.valueSubjects.get(this.name)?.next({
      value: newValue as DeepValue<TFormValues, TName>,
      oldValue: oldValue as DeepValue<TFormValues, TName>,
      form,
      cause,
    });

    form.syncMeta();

    // TODO add an option to validate async even if there are sync errors
    if (meta.errors.change.length === 0) {
      form.scheduleAsyncValidation(form.asyncValidationSpec("change", this.name));
    } else {
      form.cancelAsyncValidation("change", arrayId);
    }

    return newValue;
  };

  private createArrayEvent = (
    mutation: ArrayIdentityMutation<TItemValue>,
    lengthBefore: number,
    lengthAfter: number,
  ): FormFieldArrayEvent => {
    const timestamp = Date.now();

    switch (mutation.type) {
      case "insert":
        return {
          type: "field:array",
          path: this.name,
          operation: "insert",
          args: { index: mutation.index, value: mutation.value },
          lengthBefore,
          lengthAfter,
          timestamp,
        };
      case "remove":
        return {
          type: "field:array",
          path: this.name,
          operation: "remove",
          args: { index: mutation.index },
          lengthBefore,
          lengthAfter,
          timestamp,
        };
      case "move":
        return {
          type: "field:array",
          path: this.name,
          operation: "move",
          args: { fromIndex: mutation.fromIndex, toIndex: mutation.toIndex },
          lengthBefore,
          lengthAfter,
          timestamp,
        };
      case "swap":
        return {
          type: "field:array",
          path: this.name,
          operation: "swap",
          args: { indexA: mutation.indexA, indexB: mutation.indexB },
          lengthBefore,
          lengthAfter,
          timestamp,
        };
      default:
        mutation satisfies never;
        throw new Error("Unexpected array mutation");
    }
  };

  private updateIdentity = (
    arrayId: FieldId,
    mutation: ArrayIdentityMutation<TItemValue>,
  ): FieldId | null => {
    const { fieldIdRegistry } = this.form;

    switch (mutation.type) {
      case "insert":
        fieldIdRegistry.insert(arrayId, mutation.index);
        return null;
      case "remove":
        return fieldIdRegistry.remove(arrayId, mutation.index);
      case "move":
        fieldIdRegistry.move(arrayId, mutation.fromIndex, mutation.toIndex);
        return null;
      case "swap":
        fieldIdRegistry.swap(arrayId, mutation.indexA, mutation.indexB);
        return null;
      default:
        mutation satisfies never;
        return null;
    }
  };

  private collectAffectedFields = (
    oldValue: TItemValue[],
    newValue: TItemValue[],
    mutation: ArrayIdentityMutation<TItemValue>,
  ): Set<DeepNames<TFormValues>> => {
    const indices: number[] = [];

    if (mutation.type === "swap") {
      indices.push(mutation.indexA, mutation.indexB);
    } else {
      const startIndex =
        mutation.type === "move" ? Math.min(mutation.fromIndex, mutation.toIndex) : mutation.index;
      const endIndex =
        mutation.type === "move"
          ? Math.max(mutation.fromIndex, mutation.toIndex)
          : Math.max(oldValue.length, newValue.length) - 1;

      for (let index = startIndex; index <= endIndex; index++) {
        indices.push(index);
      }
    }

    const fields = new Set<DeepNames<TFormValues>>();

    for (const index of indices) {
      const prefix = `${this.name}.${index}`;

      collectFieldPaths(oldValue[index], prefix, [prefix]).forEach((path) =>
        fields.add(path as DeepNames<TFormValues>),
      );
      collectFieldPaths(newValue[index], prefix, [prefix]).forEach((path) =>
        fields.add(path as DeepNames<TFormValues>),
      );

      this.form.subscribedPaths.collectSubtree(prefix, fields, { includeSelf: true });
    }

    return fields;
  };

  /**
   * @public
   */
  insert = (
    value: TItemValue,
    index?: number,
    options: ArrayUpdateOptions = {},
  ): TItemValue[] | null => {
    const currentValue = this.resolveArrayValue("insert");

    if (currentValue == null) {
      return null;
    }

    const insertIndex = index ?? currentValue.length;

    if (!Number.isInteger(insertIndex) || insertIndex < 0 || insertIndex > currentValue.length) {
      this.form._emitDiagnostic(() => ({
        code: "ARRAY_INDEX_OUT_OF_BOUNDS",
        severity: "warn",
        message: `Array index ${insertIndex} is out of bounds for "insert" on "${this.name}" (length ${currentValue.length}).`,
        path: this.name,
        context: {
          path: this.name,
          operation: "insert",
          index: insertIndex,
          length: currentValue.length,
        },
      }));
      return null;
    }

    const arrayValue = [
      ...currentValue.slice(0, insertIndex),
      value,
      ...currentValue.slice(insertIndex),
    ];

    return this.update(
      arrayValue,
      currentValue,
      { type: "insert", index: insertIndex, value },
      options,
    );
  };

  /**
   * @public
   */
  remove = (index: number, options: ArrayUpdateOptions = {}): TItemValue[] | null => {
    const currentValue = this.resolveArrayValue("remove");

    if (currentValue == null) {
      return null;
    }

    if (!Number.isInteger(index) || index < 0 || index >= currentValue.length) {
      this.form._emitDiagnostic(() => ({
        code: "ARRAY_INDEX_OUT_OF_BOUNDS",
        severity: "warn",
        message: `Array index ${index} is out of bounds for "remove" on "${this.name}" (length ${currentValue.length}).`,
        path: this.name,
        context: {
          path: this.name,
          operation: "remove",
          index,
          length: currentValue.length,
        },
      }));
      return null;
    }

    const newValue = [...currentValue.slice(0, index), ...currentValue.slice(index + 1)];

    return this.update(newValue, currentValue, { type: "remove", index }, options);
  };

  /**
   * @public
   */
  move = (
    fromIndex: number,
    toIndex: number,
    options: ArrayUpdateOptions = {},
  ): TItemValue[] | null => {
    const currentValue = this.resolveArrayValue("move");

    if (currentValue == null) {
      return null;
    }

    if (
      !Number.isInteger(fromIndex) ||
      fromIndex < 0 ||
      fromIndex >= currentValue.length ||
      !Number.isInteger(toIndex) ||
      toIndex < 0 ||
      toIndex >= currentValue.length
    ) {
      this.form._emitDiagnostic(() => ({
        code: "ARRAY_INDEX_OUT_OF_BOUNDS",
        severity: "warn",
        message: `Array indices (${fromIndex}, ${toIndex}) are out of bounds for "move" on "${this.name}" (length ${currentValue.length}).`,
        path: this.name,
        context: {
          path: this.name,
          operation: "move",
          index: fromIndex,
          secondIndex: toIndex,
          length: currentValue.length,
        },
      }));
      return null;
    }

    if (fromIndex === toIndex) {
      return currentValue;
    }

    const newValue = [...currentValue];
    const [item] = newValue.splice(fromIndex, 1);
    newValue.splice(toIndex, 0, item);

    return this.update(newValue, currentValue, { type: "move", fromIndex, toIndex }, options);
  };

  /**
   * @public
   */
  swap = (
    indexA: number,
    indexB: number,
    options: ArrayUpdateOptions = {},
  ): TItemValue[] | null => {
    const currentValue = this.resolveArrayValue("swap");

    if (currentValue == null) {
      return null;
    }

    if (
      !Number.isInteger(indexA) ||
      indexA < 0 ||
      indexA >= currentValue.length ||
      !Number.isInteger(indexB) ||
      indexB < 0 ||
      indexB >= currentValue.length
    ) {
      this.form._emitDiagnostic(() => ({
        code: "ARRAY_INDEX_OUT_OF_BOUNDS",
        severity: "warn",
        message: `Array indices (${indexA}, ${indexB}) are out of bounds for "swap" on "${this.name}" (length ${currentValue.length}).`,
        path: this.name,
        context: {
          path: this.name,
          operation: "swap",
          index: indexA,
          secondIndex: indexB,
          length: currentValue.length,
        },
      }));
      return null;
    }

    if (indexA === indexB) {
      return currentValue;
    }

    const newValue = [...currentValue];
    const temp = newValue[indexA];
    newValue[indexA] = newValue[indexB];
    newValue[indexB] = temp;

    return this.update(newValue, currentValue, { type: "swap", indexA, indexB }, options);
  };
}
