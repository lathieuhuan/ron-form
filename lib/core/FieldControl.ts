import type { FormControl } from "./FormControl";
import type { DeepNames, DeepValue } from "./types";
import type { FieldApi, HandleChangeOptions } from "./types/field-api";

export class FieldControl<TFormValues, TName extends DeepNames<TFormValues>>
  implements FieldApi<TFormValues, TName>
{
  form: FormControl<TFormValues>;
  name: TName;

  constructor(form: FormControl<TFormValues>, name: TName) {
    this.form = form;
    this.name = name;
  }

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
