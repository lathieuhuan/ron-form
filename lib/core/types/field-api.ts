import type { ChangeCause } from "./form-api";
import type { DeepNames, DeepValue } from "./name-value";

// FOR EXTERNAL USE, do NOT define internal-only APIs in here

/**
 * Dot-separated field identity path.
 * Property segments use their key name; array item segments use `:<id>` (e.g. `contacts.:1.name`).
 * Property keys starting with `:` are not supported.
 */
export type FieldId = string;

export type HandleChangeOptions = {
  cause?: ChangeCause;
};

export interface FieldApi<TFormValues, TName extends DeepNames<TFormValues>> {
  handleChange(value: DeepValue<TFormValues, TName>, options?: HandleChangeOptions): void;
  handleTouch(): void;
  handleBlur(): void;
}
