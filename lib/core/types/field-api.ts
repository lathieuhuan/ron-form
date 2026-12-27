import type { ChangeCause } from "./form-api";
import type { DeepNames, DeepValue } from "./name-value";

export type HandleChangeOptions = {
  cause?: ChangeCause;
};

export interface FieldApi<TFormValues, TName extends DeepNames<TFormValues>> {
  handleChange(value: DeepValue<TFormValues, TName>, options?: HandleChangeOptions): void;
  handleBlur(): void;
}
