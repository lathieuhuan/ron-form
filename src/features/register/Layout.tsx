import type { FormApi } from "@lib/core";
import { useRegisterDevToolsForm } from "@src/lib/devtools";
import { USED_EMAIL, USED_USERNAME } from "./constants";
import { Form, type RegisterFormValues } from "./context";

export function Layout(props: { form: FormApi<RegisterFormValues>; children: React.ReactNode }) {
  useRegisterDevToolsForm(props.form, { id: "register", name: "Register Form" });

  return (
    <Form form={props.form}>
      <div className="h-screen p-4 overflow-y-auto">
        <div className="w-116 space-y-4">
          <h1 className="text-2xl font-bold">Register Form</h1>

          {props.children}

          <Validation />
        </div>
      </div>
    </Form>
  );
}

function Validation() {
  return (
    <div>
      <p className="mb-3 font-bold">Validation</p>

      <div className="space-y-2">
        <ValidationField
          name="Email"
          rules={[
            {
              trigger: "change",
              message: "Required — trim().lengh > 0",
            },
            {
              trigger: "change",
              message: "At least 3 characters — trim().lengh > 2",
            },
            {
              trigger: "change async",
              message: "Email format — includes('@')",
            },
            {
              trigger: "blur async",
              message: `Already in use — value !== '${USED_EMAIL}'`,
            },
          ]}
        />

        <ValidationField
          name="Username"
          rules={[
            {
              trigger: "blur",
              message: "Required — trim().lengh > 0",
            },
            {
              trigger: "blur",
              message: "At least 3 characters — trim().lengh > 2",
            },
            {
              trigger: "blur async",
              message: `Already in use — value !== '${USED_USERNAME}'`,
            },
          ]}
        />
      </div>
    </div>
  );
}

function ValidationField(props: { name: string; rules: { trigger: string; message: string }[] }) {
  return (
    <div>
      <p>{props.name}</p>
      <ul className="list-disc pl-5">
        {props.rules.map((rule) => (
          <li key={`${rule.trigger}-${rule.message}`}>
            <span className="text-primary">[{rule.trigger}]</span> {rule.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
