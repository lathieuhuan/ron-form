import {
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useSyncExternalStore,
} from "react";
import type { DeepNames, FormApi, FormMeta } from "../core";
import { FormControl } from "../core";
import { useForm } from "./hooks";
import { useField } from "./hooks/useField";
import type { ReactFieldStrictApi } from "./types";

export interface UseFormFieldProps<TFormValues, TKey extends DeepNames<TFormValues>> {
  name: TKey;
  form: FormApi<TFormValues>;
}

export interface FieldProps<TFormValues, TKey extends DeepNames<TFormValues>> {
  name: TKey;
  children?: (props: ReactFieldStrictApi<TFormValues, TKey>) => ReactElement;
}

export function createContexts<TFormValues>() {
  const FormContext = createContext<FormApi<TFormValues>>(new FormControl<TFormValues>());

  function useFormInstance() {
    return useContext(FormContext);
  }

  function Form(props: { form: FormApi<TFormValues>; children?: ReactNode }) {
    return <FormContext.Provider value={props.form}>{props.children}</FormContext.Provider>;
  }

  function FormMeta(props: {
    children: (meta: FormMeta, form: FormApi<TFormValues>) => ReactElement;
  }) {
    const form = useContext(FormContext);
    const meta = useSyncExternalStore(form.meta.subscribe, form.meta.get, form.meta.get);

    return props.children(meta, form);
  }

  function Field<TKey extends DeepNames<TFormValues>>({
    name,
    children,
  }: FieldProps<TFormValues, TKey>) {
    const form = useContext(FormContext);
    const field = useField({ name, form });

    if (children == null) {
      return null;
    }

    // console.log(`render Field "${name}"`);

    const handleChange: typeof field.handleChange = (value, options) => {
      field.handleChange(value, {
        cause: options?.cause || "user",
      });
    };

    return children({
      ...field,
      handleChange,
    });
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
