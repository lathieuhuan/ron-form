import { createContext, Fragment, type ReactNode, useContext } from "react";
import type { ChangeCause, DeepNames, FormApi, FormMeta } from "../core";
import { type UseFieldProps, useField } from "./hooks/useField";
import { useForm } from "./hooks/useForm";
import { useFormMeta } from "./hooks/useFormMeta";
import type { ReactFieldStrictApi } from "./types";

export type FieldProps<TFormValues, TName extends DeepNames<TFormValues>> = Pick<
  UseFieldProps<TFormValues, TName>,
  "isEqual"
> & {
  name: TName;
  /** Default 'user' */
  defaultChangeCause?: ChangeCause;
  children: (props: ReactFieldStrictApi<TFormValues, TName>) => ReactNode;
};

/**
 * Optional ergonomic helper for isolated, strongly typed forms.
 */
export function createFormContext<TFormValues>() {
  const FormContext = createContext<FormApi<TFormValues> | null>(null);

  function useFormInstance(): FormApi<TFormValues> {
    const form = useContext(FormContext);
    if (form == null) {
      throw new Error("Form components and hooks must be used within <Form>.");
    }
    return form;
  }

  function Form(props: { form: FormApi<TFormValues>; children?: ReactNode }) {
    return <FormContext.Provider value={props.form}>{props.children}</FormContext.Provider>;
  }

  function FormMeta(props: {
    children: (meta: FormMeta, form: FormApi<TFormValues>) => ReactNode;
  }) {
    const form = useFormInstance();
    const meta = useFormMeta(form);

    return <Fragment>{props.children(meta, form)}</Fragment>;
  }

  function Field<TKey extends DeepNames<TFormValues>>({
    name,
    children,
    defaultChangeCause = "user",
    ...restOptions
  }: FieldProps<TFormValues, TKey>) {
    const form = useFormInstance();
    const field = useField({ name, form, defaultChangeCause, ...restOptions });

    return <Fragment>{children(field)}</Fragment>;
  }

  return {
    FormContext,
    Form,
    FormMeta,
    Field,
    useForm: useForm as typeof useForm<TFormValues>,
    useFormInstance,
  };
}
