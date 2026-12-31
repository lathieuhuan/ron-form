import { DEFAULT_CHANGE_CAUSE } from "./constants";
import type { FormControl } from "./FormControl";
import type { ChangeCause, DeepNames, DeepValue, FieldMeta, ValueChangeData } from "./types";
import type { FieldApi, HandleChangeOptions } from "./types/field-api";
import type { Observer } from "./utils/createSubject";
import { update } from "./utils/object";

export type FieldControlOptions = {
  defaultChangeCause?: ChangeCause;
};

export class FieldControl<TFormValues, TName extends DeepNames<TFormValues>>
  implements FieldApi<TFormValues, TName>
{
  defaultChangeCause: ChangeCause;

  constructor(
    public form: FormControl<TFormValues>,
    public name: TName,
    options?: FieldControlOptions,
  ) {
    this.defaultChangeCause = options?.defaultChangeCause ?? DEFAULT_CHANGE_CAUSE;
  }

  /**
   * @public
   */
  getMeta = (): FieldMeta<TFormValues> => {
    return this.form.getFieldMeta(this.name);
  };

  /**
   * @public
   */
  subscribeMeta = (subscriber: Observer<FieldMeta<TFormValues>>): (() => void) => {
    return this.form.subscribeFieldMeta(this.name, subscriber);
  };

  /**
   * @public
   */
  getValue = (): DeepValue<TFormValues, TName> => {
    return this.form.getFieldValue(this.name);
  };

  /**
   * @public
   */
  subscribeValue = (subscriber: Observer<ValueChangeData<TFormValues, TName>>): (() => void) => {
    return this.form.subscribeFieldValue(this.name, subscriber);
  };

  /**
   * @public
   */
  handleChange = (value: DeepValue<TFormValues, TName>, options?: HandleChangeOptions) => {
    this.form.setFieldValue(this.name, value, {
      cause: options?.cause ?? this.defaultChangeCause,
    });
  };

  /**
   * @public
   */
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

  /**
   * @public
   */
  handleTouch = () => {
    const { name, form } = this;
    const { result } = update(form.getFieldMeta(name), "isTouched", true);

    if (form.updateAndNotifyFieldMeta(name, result)) {
      form.syncMeta();
    }
  };
}
