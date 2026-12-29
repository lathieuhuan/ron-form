import type { FormApi } from "@lib/core";
import { useRegisterDevToolsForm } from "@src/lib/devtools";
import { Form, type PastJobsFormValues } from "./context";

export function Layout({
  form,
  children,
}: {
  form: FormApi<PastJobsFormValues>;
  children: React.ReactNode;
}) {
  useRegisterDevToolsForm(form, { id: "past-jobs", name: "Past Jobs Form" });

  return (
    <Form form={form}>
      <div className="h-screen p-4 overflow-y-auto">
        <div className="w-116 space-y-4">
          <h1 className="text-2xl font-bold">Past Jobs Form</h1>

          {children}
        </div>
      </div>
    </Form>
  );
}
