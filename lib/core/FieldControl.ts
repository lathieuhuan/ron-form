import type { FormControl } from "./FormControl";
import type { DeepNames, DeepValue, FieldState, ValueChangeData } from "./types";
import type { FieldApi, HandleChangeOptions } from "./types/field-api";
import type { Observer } from "./utils/createSubject";

export class FieldControl<TFormValues, TName extends DeepNames<TFormValues>>
  implements FieldApi<TFormValues, TName>
{
  form: FormControl<TFormValues>;
  name: TName;

  private snapshot: FieldState<TFormValues, TName> | null = null;

  constructor(form: FormControl<TFormValues>, name: TName) {
    this.form = form;
    this.name = name;
  }

  getSnapshot = (): FieldState<TFormValues, TName> => {
    const value = this.form.getFieldValue(this.name);
    const meta = this.form.getFieldMeta(this.name);

    if (
      this.snapshot !== null &&
      Object.is(this.snapshot.value, value) &&
      Object.is(this.snapshot.meta, meta)
    ) {
      return this.snapshot;
    }

    this.snapshot = {
      value,
      meta,
    };

    return this.snapshot;
  };

  subscribe = (subscriber: Observer<FieldState<TFormValues, TName>>): (() => void) => {
    return this.form.subscribeField(this.name, subscriber);
  };

  getValue = (): DeepValue<TFormValues, TName> => {
    return this.form.getFieldValue(this.name);
  };

  subscribeValue = (subscriber: Observer<ValueChangeData<TFormValues, TName>>): (() => void) => {
    return this.form.subscribeFieldValue(this.name, subscriber);
  };

  handleChange = (value: DeepValue<TFormValues, TName>, options?: HandleChangeOptions) => {
    this.form.setFieldValue(this.name, value, {
      cause: options?.cause,
    });
  };

  handleBlur = () => {
    const { name, form } = this;

    const errors = form.validateSync(name, "blur", {
      shouldBlur: true,
      shouldTouch: true,
    });

    // Clean up running async validation even if:
    // - there is no running async validation
    // - there is no upcoming async validation
    const validationSpec = form.asyncValidationSpec("blur", name);
    const fieldId = form.fieldIdOf(validationSpec.name);

    if (fieldId != null) {
      form.cancelAsyncValidation("blur", fieldId);
    }

    // TODO add an option to validate async even if there are sync errors
    if (errors.length > 0) {
      return;
    }

    form.scheduleAsyncValidation(validationSpec);
  };
}
