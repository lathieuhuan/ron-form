import type { FormDevTools, InspectableForm, RegisterFormOptions } from "@lib/devtools";
import { createContext, useContext, useEffect } from "react";

export const DemoDevToolsContext = createContext<FormDevTools | null>(null);

export function useDemoDevTools(): FormDevTools {
  const devtools = useContext(DemoDevToolsContext);
  if (!devtools) {
    throw new Error("useDemoDevTools must be used within a DemoDevToolsProvider");
  }
  return devtools;
}

export function useRegisterDevToolsForm<TFormValues>(
  form: InspectableForm<TFormValues>,
  options?: RegisterFormOptions,
): void {
  const devtools = useDemoDevTools();
  const id = options?.id;
  const name = options?.name;

  useEffect(() => {
    return devtools.register(form, { id, name });
  }, [devtools, form, id, name]);
}
