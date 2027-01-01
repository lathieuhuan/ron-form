import type { Observer } from "../utils/createSubject";
import type { ChangeCause, ValueChangeData } from "./form-api";
import type { DeepNames, DeepValue } from "./name-value";
import type { FieldMeta } from "./state";

// FOR EXTERNAL USE, do NOT define internal-only APIs in here

/**
 * Dot-separated field identity path.
 * Property segments use their key name; array item segments use `:<id>` (e.g. `contacts.:1.name`).
 * Property keys starting with `:` are not supported.
 */
export type FieldId = string;

export interface HandleChangeOptions {
  cause?: ChangeCause;
}

export interface FieldApi<TFormValues, TName extends DeepNames<TFormValues>> {
  name: TName;

  getMeta(): FieldMeta<TFormValues>;

  subscribeMeta(subscriber: Observer<FieldMeta<TFormValues>>): () => void;

  getValue(): DeepValue<TFormValues, TName>;

  subscribeValue(subscriber: Observer<ValueChangeData<TFormValues, TName>>): () => void;

  handleChange(value: DeepValue<TFormValues, TName>, options?: HandleChangeOptions): void;

  handleTouch(): void;

  handleBlur(): void;
}
