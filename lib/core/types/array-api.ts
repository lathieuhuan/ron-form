import type { FieldId } from "./field-api";
import type { ChangeCause } from "./form-api";
import type { DeepItemValue, DeepNames } from "./name-value";

// FOR EXTERNAL USE, do NOT define internal-only APIs in here

export type ArrayUpdateOptions = {
  /** If true, skip array validation. Item validators are not run by array mutations. */
  dontValidate?: boolean;
  cause?: ChangeCause;
};

export type FieldArrayOptions = {
  defaultChangeCause?: ChangeCause;
};

export interface FieldArrayApi<
  TFormValues,
  TField extends DeepNames<TFormValues>,
  TItemValue = DeepItemValue<TFormValues, TField>,
> {
  getValue(): TItemValue[];

  getItemId(index: number, defaultId: string): NonNullable<string>;
  getItemId(index: number, defaultId?: string): string | null;

  /** @returns the stable list of item IDs for the array field. */
  getItemIds(): readonly FieldId[];

  insert(value: TItemValue, index?: number, options?: ArrayUpdateOptions): TItemValue[] | null;

  remove(index: number, options?: ArrayUpdateOptions): TItemValue[] | null;

  move(fromIndex: number, toIndex: number, options?: ArrayUpdateOptions): TItemValue[] | null;

  swap(indexA: number, indexB: number, options?: ArrayUpdateOptions): TItemValue[] | null;
}
