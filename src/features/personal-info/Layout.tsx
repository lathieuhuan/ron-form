import type { FormApi } from "@lib/core";
import { useRegisterDevToolsForm } from "@src/lib/devtools";
import { ApiTryout } from "./ApiTryout";
import { Form, type PersonalInfoFormValues } from "./context";

export function Layout({
  form,
  children,
}: {
  form: FormApi<PersonalInfoFormValues>;
  children: React.ReactNode;
}) {
  useRegisterDevToolsForm(form, { id: "personal-info", name: "Personal Info Form" });

  return (
    <Form form={form}>
      <div className="h-screen p-4 overflow-y-auto">
        <div className="w-116 space-y-4">
          <h1 className="text-2xl font-bold">Personal Info Form</h1>

          {children}

          <ApiTryout form={form} />
        </div>
      </div>
    </Form>
  );
}
